import "server-only";

import { cache } from "react";
import { blockKind, cleanResponse, isEntryBlock, readableResponse, workOnly } from "@/content/teaching-patterns/responses.ts";
import { attemptsForQuestion, getConsents, submitAttempt } from "@/lib/attempts/store";
import { lessonQuestionId } from "@/lib/lessons/answers.ts";
import { lessonFileSchema, type LessonFile } from "@/lib/lessons/format";
import { sameEntry } from "@/lib/lessons/same-entry.ts";
import { getDraft, LessonsNotReadyError, LessonStoreError } from "@/lib/lessons/store";
import { canStudy, openSubjects } from "@/lib/subjects/store";
import type { Viewer } from "@/lib/auth/viewer";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site, subjects } from "@/site/site";

/**
 * Lessons as students see them, and what they write in them.
 * Student pages read only the published_lessons view, which has no answers or
 * teacher notes in it (migration 0015). A student reads only the lessons of
 * their own subjects (migration 0020), so every way to read one asks who it is.
 */

export type PublicLesson = Omit<LessonFile, "private">;
export type PublishedSummary = { subject: string; id: string; version: number; title: string; summary: string };
type Reader = Pick<Viewer, "userId" | "role">;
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

/** Everything that is published, whoever is asking. Only for an Administrator's pages and for subject names. Read once per page view. */
export const listAllPublished = cache(async (): Promise<PublishedSummary[]> => {
  const { data, error } = await db().from("published_lessons").select("subject, lesson_id, version, title, summary").eq("site", site.id).order("published_at");
  if (error) fail("list", error);
  return data.map((row) => ({ subject: row.subject, id: row.lesson_id, version: row.version, title: row.title, summary: row.summary ?? "" }));
});

/** The lessons this person can read. */
export async function listPublished(reader: Reader): Promise<PublishedSummary[]> {
  const [all, open] = await Promise.all([listAllPublished(), openSubjects(reader)]);
  return all.filter((lesson) => open.includes(lesson.subject));
}

export async function getPublished(reader: Reader, subject: string, id: string): Promise<PublicLesson | null> {
  if (!(await canStudy(reader, subject))) return null;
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

/** Shows this version to students, and returns it. The caller must already be checked as an Administrator. */
export async function publishLesson(administratorId: string, subject: string, id: string, version: number) {
  if (!subjects.some((known) => known.id === subject)) throw new LessonStoreError(`This site has no subject called “${subject}”. It has: ${subjects.map((known) => known.id).join(", ")}.`);
  const draft = await getDraft("lesson", subject, id);
  if (!draft) throw new LessonStoreError("This lesson is no longer saved.");
  if (draft.version !== version) throw new LessonStoreError(`Version ${draft.version} has been saved since you opened this page. Reload to check it first.`);
  await setVisible(administratorId, subject, id, version, true);
  return draft;
}

/** Hides the lesson. Students keep what they wrote, and see it again if the lesson comes back. */
export async function hideLesson(administratorId: string, subject: string, id: string) {
  const shown = (await listAllPublished()).find((lesson) => lesson.subject === subject && lesson.id === id);
  if (shown) await setVisible(administratorId, subject, id, shown.version, false);
}

async function draftId(subject: string, id: string, version: number): Promise<string> {
  const { data, error } = await db().from("lesson_drafts").select("id").eq("site", site.id).eq("kind", "lesson").eq("subject", subject).eq("content_id", id).eq("version", version).single();
  if (error) fail("draft lookup", error);
  return data.id;
}

async function setVisible(administratorId: string, subject: string, id: string, version: number, visible: boolean) {
  // The trigger fills in the subject, lesson and version from the draft.
  const { error } = await db().from("lesson_publications").insert({ site: site.id, draft_id: await draftId(subject, id, version), subject, lesson_id: id, version, visible, changed_by: administratorId });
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

type EntryInput = { subject: string; lessonId: string; version: number; blockId: string; answers: unknown };

/** Finds the activity in the lesson students see now, and keeps only what belongs in it. */
async function readEntry(userId: string, input: EntryInput) {
  const lesson = await getPublished({ userId, role: "learner" }, input.subject, input.lessonId);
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
  return { lesson, block, answers: cleaned.answers };
}

async function storeEntry(userId: string, { lesson, block, answers }: Awaited<ReturnType<typeof readEntry>>) {
  const savedAt = new Date().toISOString();
  const { error } = await db().from("lesson_entries").upsert({
    site: site.id, clerk_user_id: userId, subject: lesson.subject, lesson_id: lesson.id, lesson_version: lesson.version,
    block_id: block.id, block_kind: blockKind(block), answers, updated_at: savedAt,
  });
  if (error) fail("save", error);
  return savedAt;
}

/** The caller must already be checked as a student. Only their own row is written. */
export async function saveEntry(userId: string, input: EntryInput) {
  return storeEntry(userId, await readEntry(userId, input));
}

/**
 * Sends one answer for grading. The caller must already be checked as a student.
 * The work is saved first, so it is kept even when sending is refused.
 */
export async function sendEntry(userId: string, input: EntryInput) {
  const entry = await readEntry(userId, input);
  await storeEntry(userId, entry);
  const { lesson, block, answers } = entry;
  if (!block.question) throw new LessonStoreError("This activity is not graded.");
  if (lesson.version !== input.version) throw new LessonStoreError("This lesson was updated while you had it open. Your work is saved. Reload the page, check your answer, then send it.");
  if (readableResponse(block, answers).length === 0) throw new LessonStoreError("Write an answer before you send it. You can write “I’m not sure.”");
  if (!(await getConsents(userId)).reviewer_access) throw new LessonStoreError("Your work is saved, but nobody can grade it until you let your teacher review your work in Settings.");
  const questionId = lessonQuestionId(lesson.subject, lesson.id, block.question.id);
  const latest = (await attemptsForQuestion(userId, questionId)).at(-1);
  // Pressing the button twice must not make two answers.
  if (latest && latest.questionVersion === block.question.version && sameEntry(latest.answer.parts, workOnly(answers))) return;
  await submitAttempt({
    userId, questionId, questionVersion: block.question.version, contentVersion: lesson.version,
    answer: { text: "", parts: workOnly(answers) }, assistance: null, unclearWords: "",
    lesson: { draftId: await draftId(lesson.subject, lesson.id, lesson.version), blockId: block.id },
  });
}
