import "server-only";

import {
  checkLesson,
  checkLessonPlan,
  checkPlanAgainstLesson,
  decideSave,
  type LessonContent,
  type LessonFile,
  type LessonIssue,
  type LessonPlanFile,
} from "@/lib/lessons/format";
import { contentHash } from "@/lib/lessons/hash";
import { bearerKey, hashKey, newKey } from "@/lib/lessons/keys";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";

/** Lessons and keys belong to one teaching site. This app serves one site today. */
const SITE = "lauren-studies";

export type DraftKind = "lesson" | "lesson-plan";
export type ApiKey = { id: string; name: string; hint: string; subjects: string[]; createdAt: string; revokedAt: string | null };
export type DraftSummary = { kind: DraftKind; subject: string; id: string; version: number; title: string; savedAt: string };
export type SaveOutcome =
  | { status: "checked" | "saved" | "unchanged"; draft: { kind: DraftKind; subject: string; id: string; version: number } }
  | { status: "invalid" | "conflict" | "forbidden"; issues: LessonIssue[] };

export class LessonStoreError extends Error {}
/** The database has no lesson tables yet, or is not connected. */
export class LessonsNotReadyError extends LessonStoreError {}

type DbError = { code?: string; message: string };

function fail(action: string, error: DbError): never {
  if (error.code === "42P01" || error.code === "PGRST205") throw new LessonsNotReadyError("Saving lessons needs migration 0012, which has not been applied yet.");
  if (error.code === "42703" || error.code === "PGRST204") throw new LessonsNotReadyError("Saving lessons needs migration 0013, which has not been applied yet.");
  console.error(`[lessons] ${action} failed: ${error.message}`);
  throw new LessonStoreError("The lesson database did not respond as expected. Nothing was changed.");
}

function db() {
  if (!isSupabaseConfigured()) throw new LessonsNotReadyError("Saving is not connected in this environment.");
  return createServiceClient();
}

/** Null when the key is missing, unknown or turned off. */
export async function findApiKey(authorization: string | null): Promise<{ id: string; subjects: string[] } | null> {
  const key = bearerKey(authorization);
  if (!key) return null;
  const { data, error } = await db().from("lesson_api_keys").select("id, subjects").eq("site", SITE).eq("key_hash", hashKey(key)).is("revoked_at", null).maybeSingle();
  if (error) fail("key lookup", error);
  return data;
}

async function latestDraft(kind: DraftKind, subject: string, id: string) {
  const { data, error } = await db()
    .from("lesson_drafts")
    .select("version, content, private, content_hash, created_at")
    .eq("site", SITE).eq("kind", kind).eq("subject", subject).eq("content_id", id)
    .order("version", { ascending: false }).limit(1).maybeSingle();
  if (error) fail("draft lookup", error);
  return data as { version: number; content: Record<string, unknown>; private: Record<string, unknown>; content_hash: string; created_at: string } | null;
}

export async function getDraft(kind: "lesson", subject: string, id: string): Promise<LessonFile | null>;
export async function getDraft(kind: "lesson-plan", subject: string, id: string): Promise<LessonPlanFile | null>;
export async function getDraft(kind: DraftKind, subject: string, id: string): Promise<LessonContent | null>;
export async function getDraft(kind: DraftKind, subject: string, id: string): Promise<LessonContent | null> {
  const row = await latestDraft(kind, subject, id);
  if (!row) return null;
  // Checked again on the way out, so a draft saved under older rules cannot break a page.
  const raw = { ...row.content, private: row.private };
  const checked = kind === "lesson" ? checkLesson(raw) : checkLessonPlan(raw);
  if (!checked.ok) throw new LessonStoreError("This draft no longer matches the lesson format. Send it again with a higher version.");
  return checked.value;
}

/** Latest version of each draft, newest first. */
export async function listDrafts(subjects?: string[]): Promise<DraftSummary[]> {
  const latest = new Map<string, DraftSummary>();
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    let query = db().from("lesson_drafts").select("kind, subject, content_id, version, title, created_at").eq("site", SITE).order("created_at", { ascending: false }).order("id").range(from, from + pageSize - 1);
    if (subjects) query = query.in("subject", subjects);
    const { data, error } = await query;
    if (error) fail("draft list", error);
    for (const row of data) {
      const key = `${row.kind}/${row.subject}/${row.content_id}`;
      const known = latest.get(key);
      if (!known || row.version > known.version) latest.set(key, { kind: row.kind, subject: row.subject, id: row.content_id, version: row.version, title: row.title, savedAt: row.created_at });
    }
    if (data.length < pageSize) break;
  }
  return [...latest.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/**
 * Checks a lesson or lesson plan and, unless checkOnly, saves it as a draft.
 * Used by both the API and the import page, so they apply the same rules.
 */
export async function submitDraft(
  kind: DraftKind,
  raw: unknown,
  author: { apiKeyId: string; subjects: string[] } | { userId: string },
  checkOnly: boolean,
): Promise<SaveOutcome> {
  const checked = kind === "lesson" ? checkLesson(raw) : checkLessonPlan(raw);
  if (!checked.ok) return { status: "invalid", issues: checked.issues };
  const file: LessonContent = checked.value;
  if ("subjects" in author && !author.subjects.includes(file.subject)) {
    return { status: "forbidden", issues: [{ path: "subject", message: `This key cannot add to "${file.subject}". It covers: ${author.subjects.join(", ")}` }] };
  }
  if (file.format === "lesson-plan/v1") {
    const issues = checkPlanAgainstLesson(file, await getDraft("lesson", file.subject, file.lessonId));
    if (issues.length > 0) return { status: "invalid", issues };
  }

  const next = { version: file.version, hash: contentHash(file) };
  const draft = { kind, subject: file.subject, id: file.id, version: file.version };
  const decide = async (): Promise<SaveOutcome | "insert"> => {
    const latest = await latestDraft(kind, file.subject, file.id);
    const decision = decideSave(latest ? { version: latest.version, hash: latest.content_hash } : null, next);
    if (decision === "unchanged") return { status: "unchanged", draft };
    if (decision === "conflict") return { status: "conflict", issues: [{ path: "version", message: `Version ${latest?.version} is already saved with different content. Use version ${(latest?.version ?? 0) + 1} or higher.` }] };
    return "insert";
  };

  const decision = await decide();
  if (decision !== "insert") return decision;
  if (checkOnly) return { status: "checked", draft };

  const { private: privatePart, ...content } = file;
  const { error } = await db().from("lesson_drafts").insert({
    site: SITE,
    kind,
    subject: file.subject,
    content_id: file.id,
    version: file.version,
    title: file.title,
    content,
    private: privatePart,
    content_hash: next.hash,
    ...("userId" in author ? { created_by: author.userId } : { api_key_id: author.apiKeyId }),
  });
  if (error?.code === "23505") {
    // The same version arrived twice at once. Report on whichever was stored.
    const again = await decide();
    if (again !== "insert") return again;
  }
  if (error) fail("draft save", error);
  return { status: "saved", draft };
}

export async function listApiKeys(): Promise<ApiKey[]> {
  const { data, error } = await db().from("lesson_api_keys").select("id, name, key_hint, subjects, created_at, revoked_at").eq("site", SITE).order("created_at", { ascending: false });
  if (error) fail("key list", error);
  return data.map((row) => ({ id: row.id, name: row.name, hint: row.key_hint, subjects: row.subjects, createdAt: row.created_at, revokedAt: row.revoked_at }));
}

/** Returns the full key. This is the only time it exists outside the caller's hands. */
export async function createApiKey(userId: string, name: string, subjects: string[]): Promise<string> {
  const { key, hash, hint } = newKey();
  const { error } = await db().from("lesson_api_keys").insert({ site: SITE, name, key_hash: hash, key_hint: hint, subjects, created_by: userId });
  if (error) fail("key creation", error);
  return key;
}

export async function revokeApiKey(id: string) {
  const { error } = await db().from("lesson_api_keys").update({ revoked_at: new Date().toISOString() }).eq("site", SITE).eq("id", id).is("revoked_at", null);
  if (error) fail("key revocation", error);
}
