import "server-only";

import { cache } from "react";
import { blockKind, cleanResponse, isEntryBlock } from "@/content/teaching-patterns/responses.ts";
import { lessonFileSchema, type LessonFile } from "@/lib/lessons/format";
import { getDraft, LessonsNotReadyError, LessonStoreError } from "@/lib/lessons/store";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site, subjects } from "@/site/site";

/**
 * Lessons as students see them, and what they write in them.
 * Student pages read only the published_lessons view, which has no answers or
 * teacher notes in it (migration 0015).
 */

export type PublicLesson = Omit<LessonFile, "private">;
export type PublishedSummary = { subject: string; id: string; version: number; title: string; summary: string };
export type SavedEntry = { answers: Record<string, string>; savedAt: string };

function db() {
  if (!isSupabaseConfigured()) throw new LessonsNotReadyError("Lessons are not connected in this environment.");
  return createServiceClient();
}

function fail(action: string, error: { code?: string; message: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205") throw new LessonsNotReadyError("Showing lessons to students needs database script 0015, which has not been run yet.");
  console.error(`[published lessons] ${action} failed: ${error.message}`);
  throw new LessonStoreError("The lesson database did not respond as expected. Please try again.");
}

/** Read once per page view, because the menu and the page both ask. */
export const listPublished = cache(async (): Promise<PublishedSummary[]> => {
  const { data, error } = await db().from("published_lessons").select("subject, lesson_id, version, title, summary").eq("site", site.id).order("published_at");
  if (error) fail("list", error);
  return data.map((row) => ({ subject: row.subject, id: row.lesson_id, version: row.version, title: row.title, summary: row.summary ?? "" }));
});

export async function getPublished(subject: string, id: string): Promise<PublicLesson | null> {
  const { data, error } = await db().from("published_lessons").select("content").eq("site", site.id).eq("subject", subject).eq("lesson_id", id).maybeSingle();
  if (error) fail("read", error);
  if (!data) return null;
  const parsed = lessonFileSchema.safeParse(data.content);
  if (!parsed.success) throw new LessonStoreError("This lesson could not be opened. Please tell your teacher.");
  // The schema fills in an empty private part. Take it out, so no page can even ask for it.
  const { private: _none, ...lesson } = parsed.data;
  void _none;
  return lesson;
}

/** Shows this version to students. The caller must already be checked as an Administrator. */
export async function publishLesson(administratorId: string, subject: string, id: string, version: number) {
  if (!subjects.some((known) => known.id === subject)) throw new LessonStoreError(`This site has no subject called “${subject}”. It has: ${subjects.map((known) => known.id).join(", ")}.`);
  const draft = await getDraft("lesson", subject, id);
  if (!draft) throw new LessonStoreError("This lesson is no longer saved.");
  if (draft.version !== version) throw new LessonStoreError(`Version ${draft.version} has been saved since you opened this page. Reload to check it first.`);
  await setVisible(administratorId, subject, id, version, true);
}

/** Hides the lesson. Students keep what they wrote, and see it again if the lesson comes back. */
export async function hideLesson(administratorId: string, subject: string, id: string) {
  const shown = (await listPublished()).find((lesson) => lesson.subject === subject && lesson.id === id);
  if (shown) await setVisible(administratorId, subject, id, shown.version, false);
}

async function setVisible(administratorId: string, subject: string, id: string, version: number, visible: boolean) {
  const found = await db().from("lesson_drafts").select("id").eq("site", site.id).eq("kind", "lesson").eq("subject", subject).eq("content_id", id).eq("version", version).single();
  if (found.error) fail("draft lookup", found.error);
  // The trigger fills in the subject, lesson and version from the draft.
  const { error } = await db().from("lesson_publications").insert({ site: site.id, draft_id: found.data.id, subject, lesson_id: id, version, visible, changed_by: administratorId });
  if (error) fail("publish", error);
}

/** This student's own entries, by block. An entry from an earlier version is used until the block is changed. */
export async function getEntries(userId: string, lesson: PublicLesson): Promise<Record<string, SavedEntry>> {
  const { data, error } = await db()
    .from("lesson_entries")
    .select("block_id, block_kind, answers, updated_at")
    .eq("site", site.id).eq("clerk_user_id", userId).eq("subject", lesson.subject).eq("lesson_id", lesson.id).lte("lesson_version", lesson.version)
    .order("lesson_version", { ascending: false });
  if (error) fail("entries", error);
  const kinds = new Map(lesson.sections.flatMap((section) => section.blocks).filter(isEntryBlock).map((block) => [block.id, blockKind(block)]));
  const entries: Record<string, SavedEntry> = {};
  for (const row of data) {
    if (kinds.get(row.block_id) === row.block_kind) entries[row.block_id] ??= { answers: row.answers as Record<string, string>, savedAt: row.updated_at };
  }
  return entries;
}

/** The caller must already be checked as a student. Only their own row is written. */
export async function saveEntry(userId: string, input: { subject: string; lessonId: string; version: number; blockId: string; answers: unknown }) {
  const lesson = await getPublished(input.subject, input.lessonId);
  if (!lesson) throw new LessonStoreError("This lesson is closed at the moment, so your work was not saved. Copy it somewhere safe.");
  const block = lesson.sections.flatMap((section) => section.blocks).find((candidate) => candidate.id === input.blockId);
  if (!block || !isEntryBlock(block)) throw new LessonStoreError("This activity is not in the lesson any more. Copy your work somewhere safe.");
  const cleaned = cleanResponse(block, input.answers);
  if (!cleaned.ok) throw new LessonStoreError(cleaned.message);
  // A new version may arrive while the page is open. The work still counts, unless the activity itself has changed.
  const sent = Object.values(input.answers as Record<string, unknown>).filter(Boolean).length;
  if (lesson.version !== input.version && Object.keys(cleaned.answers).length < sent) {
    throw new LessonStoreError("This activity was changed while you had it open, so your last change was not saved. Copy it, then reload the page.");
  }
  const savedAt = new Date().toISOString();
  const { error } = await db().from("lesson_entries").upsert({
    site: site.id, clerk_user_id: userId, subject: lesson.subject, lesson_id: lesson.id, lesson_version: lesson.version,
    block_id: block.id, block_kind: blockKind(block), answers: cleaned.answers, updated_at: savedAt,
  });
  if (error) fail("save", error);
  return savedAt;
}
