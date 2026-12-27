import "server-only";

import { checkLesson, MAX_BODY_BYTES } from "@/lib/lessons/format";
import { canonical, contentHash } from "@/lib/lessons/hash";
import { getDraft, LessonsNotReadyError, LessonStoreError, submitDraft } from "@/lib/lessons/store";
import { describeProblems, finishLesson, newLesson, slugFrom, toWorking, workingLessonSchema, type Problem, type WorkingLesson } from "@/lib/lessons/working";
import { raiseQuestions, separateCopies } from "@/lib/lessons/teacher-parts";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site, subjects } from "@/site/site";

/**
 * Lessons that are still being written (migration 0018). Every caller must
 * already be checked as an Administrator. Nothing here reaches a student: a
 * working copy becomes a saved version first, and is then published separately.
 */

/** revision is null until the first change is saved. latestVersion is the newest saved version, or 0. */
export type OpenLesson = { lesson: WorkingLesson; revision: number | null; baseVersion: number; latestVersion: number };
export type WorkingSummary = { subject: string; id: string; title: string; baseVersion: number; savedAt: string };
export type Finished = { ok: true; version: number } | { ok: false; problems: Problem[] };

/** Someone saved this lesson from another window. */
export class WorkingCopyChangedError extends LessonStoreError {
  constructor() {
    super("This lesson was changed in another window, so your last changes were not saved here.");
  }
}

function db() {
  if (!isSupabaseConfigured()) throw new LessonsNotReadyError("Saving is not connected in this environment.");
  return createServiceClient();
}

function fail(action: string, error: { code?: string; message: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205") throw new LessonsNotReadyError("Writing lessons here needs database script 0018, which has not been run yet.");
  console.error(`[lesson editor] ${action} failed: ${error.message}`);
  throw new LessonStoreError("The lesson could not be saved or opened. Please try again.");
}

const rows = () => db().from("lesson_working_copies");
const key = (subject: string, id: string) => ({ site: site.id, subject, lesson_id: id });

async function readRow(subject: string, id: string) {
  const { data, error } = await rows().select("content, private, revision, base_version").match(key(subject, id)).maybeSingle();
  if (error) fail("open", error);
  return data as { content: Record<string, unknown>; private: Record<string, unknown>; revision: number; base_version: number } | null;
}

export async function listWorking(): Promise<WorkingSummary[]> {
  const { data, error } = await rows().select("subject, lesson_id, title, base_version, updated_at").eq("site", site.id).order("updated_at", { ascending: false });
  if (error) fail("list", error);
  return data.map((row) => ({ subject: row.subject, id: row.lesson_id, title: row.title, baseVersion: row.base_version, savedAt: row.updated_at }));
}

/** The unfinished copy if there is one, otherwise the newest saved version. */
export async function openLesson(subject: string, id: string): Promise<OpenLesson | null> {
  const [row, draft] = await Promise.all([readRow(subject, id), getDraft("lesson", subject, id)]);
  const latestVersion = draft?.version ?? 0;
  if (row) return { lesson: workingLessonSchema.parse({ ...row.content, private: row.private }), revision: row.revision, baseVersion: row.base_version, latestVersion };
  return draft ? { lesson: toWorking(draft), revision: null, baseVersion: draft.version, latestVersion } : null;
}

function columns(userId: string, lesson: WorkingLesson) {
  const { private: privatePart, ...content } = lesson;
  return { title: lesson.title, content, private: privatePart, updated_by: userId, updated_at: new Date().toISOString() };
}

/** Starts an empty lesson and returns its ID, which never changes afterwards. */
export async function startLesson(userId: string, subject: string, title: string): Promise<string> {
  if (!subjects.some((known) => known.id === subject)) throw new LessonStoreError("Choose a subject.");
  const base = slugFrom(title);
  for (let count = 1; count <= 50; count += 1) {
    const id = count === 1 ? base : `${base}-${count}`;
    if (await getDraft("lesson", subject, id)) continue;
    const { error } = await rows().insert({ ...key(subject, id), base_version: 0, ...columns(userId, newLesson(subject, id, title)) });
    if (!error) return id;
    if (error.code !== "23505") fail("start", error);
  }
  throw new LessonStoreError("There are already many lessons with this title. Choose another one.");
}

/** Saves over the unfinished copy, unless another window saved first. Returns the new revision. */
export async function saveWorking(userId: string, raw: unknown, revision: number | null, baseVersion: number): Promise<number> {
  const parsed = workingLessonSchema.safeParse(raw);
  if (!parsed.success) throw new LessonStoreError(parsed.error.issues.find((issue) => issue.path[0] === "title")?.message ?? "This lesson could not be read, so it was not saved.");
  const lesson = parsed.data;
  if (Buffer.byteLength(JSON.stringify(lesson)) > MAX_BODY_BYTES) throw new LessonStoreError(`This lesson is larger than ${MAX_BODY_BYTES / 1024} KB. Split it into two lessons.`);
  const id = key(lesson.subject, lesson.id);
  if (revision === null) {
    const { error } = await rows().insert({ ...id, base_version: baseVersion, ...columns(userId, lesson) });
    if (error?.code === "23505") throw new WorkingCopyChangedError();
    if (error) fail("save", error);
    return 1;
  }
  const { data, error } = await rows().update({ ...columns(userId, lesson), revision: revision + 1 }).match({ ...id, revision }).select("revision");
  if (error) fail("save", error);
  if (data.length === 0) throw new WorkingCopyChangedError();
  return revision + 1;
}

/** Removes the unfinished copy. Saved versions stay. */
export async function discardWorking(subject: string, id: string, revision: number) {
  const { data, error } = await rows().delete().match({ ...key(subject, id), revision }).select("revision");
  if (error) fail("discard", error);
  if (data.length === 0) throw new WorkingCopyChangedError();
}

/** Runs the full lesson/v1 check, then saves the copy as the next version. Students see it only once it is published. */
export async function finishWorking(userId: string, subject: string, id: string, revision: number): Promise<Finished> {
  const [row, latest] = await Promise.all([readRow(subject, id), getDraft("lesson", subject, id)]);
  if (!row || row.revision !== revision) throw new WorkingCopyChangedError();
  if ((latest?.version ?? 0) !== row.base_version) throw new LessonStoreError(`Version ${latest?.version} was added while you were writing. Reload the page to choose which one to keep.`);
  const working = workingLessonSchema.parse({ ...row.content, private: row.private });

  // Writing something and undoing it should not make a new version.
  if (latest) {
    const same = checkLesson(finishLesson(working, latest.version));
    if (same.ok && contentHash(same.value) === contentHash(latest)) {
      await discardWorking(subject, id, revision);
      return { ok: true, version: latest.version };
    }
  }

  const version = (latest?.version ?? 0) + 1;
  const separate = separateCopies(working);
  const ready = latest ? raiseQuestions(separate, toWorking(latest), (left, right) => canonical(left) === canonical(right)) : separate;
  const finished = finishLesson(ready, version) as WorkingLesson;
  const result = await submitDraft("lesson", finished, { userId }, false);
  if (result.status === "conflict") throw new LessonStoreError("Another version was added at the same moment. Reload the page.");
  if ("issues" in result) return { ok: false, problems: describeProblems(finished, result.issues) };
  await discardWorking(subject, id, revision);
  return { ok: true, version };
}

/** Keeps the writing, but on top of the version that arrived in the meantime. That version stays in the history. */
export async function keepWorking(userId: string, subject: string, id: string, revision: number) {
  const latest = await getDraft("lesson", subject, id);
  const { data, error } = await rows().update({ base_version: latest?.version ?? 0, revision: revision + 1, updated_by: userId, updated_at: new Date().toISOString() }).match({ ...key(subject, id), revision }).select("revision");
  if (error) fail("keep", error);
  if (data.length === 0) throw new WorkingCopyChangedError();
}
