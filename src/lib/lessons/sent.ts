import "server-only";

import { isEntryBlock, type EntryBlock } from "@/content/teaching-patterns/responses.ts";
import type { Viewer } from "@/lib/auth/viewer";
import { StoreError, attemptForReviewer, getConsents, getSeenReviewIds, listOwnAttempts, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import { isLessonQuestionId, lessonQuestionId } from "@/lib/lessons/answers.ts";
import { lessonFileSchema, type LessonFile } from "@/lib/lessons/format";
import type { PublicLesson } from "@/lib/lessons/published";
import { createServiceClient } from "@/lib/supabase/server";

/** What an answer sent from a lesson belongs to, in the version the student answered. No marking in it. */
export type SentFrom = { subject: string; lessonId: string; version: number; lessonTitle: string; block: EntryBlock };

function check<T>({ data, error }: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (error || !data) {
    console.error(`[lesson answers] ${what} failed: ${error?.message ?? "no data"}`);
    throw new StoreError("The lesson for this answer could not be loaded. Please try again.");
  }
  return data;
}

/**
 * The lesson and activity behind each of these attempts, by attempt ID.
 * The caller must already be allowed to see the attempts. Other kinds of answer are skipped.
 */
export async function sentFrom(attempts: AttemptSummary[]): Promise<Map<string, SentFrom>> {
  const ids = attempts.filter((attempt) => isLessonQuestionId(attempt.questionId)).map((attempt) => attempt.id);
  if (ids.length === 0) return new Map();
  const db = createServiceClient();
  const links = check(await db.from("question_attempts").select("id, lesson_draft_id, lesson_block_id").in("id", ids), "link lookup") as { id: string; lesson_draft_id: string; lesson_block_id: string }[];
  const drafts = check(await db.from("lesson_drafts").select("id, content").in("id", [...new Set(links.map((link) => link.lesson_draft_id))]), "lesson lookup") as { id: string; content: unknown }[];
  const lessons = new Map(drafts.flatMap((draft) => {
    const parsed = lessonFileSchema.safeParse(draft.content);
    return parsed.success ? [[draft.id, parsed.data] as const] : [];
  }));
  return new Map(links.flatMap((link) => {
    const lesson = lessons.get(link.lesson_draft_id);
    const block = lesson?.sections.flatMap((section) => section.blocks).find((candidate) => candidate.id === link.lesson_block_id);
    return lesson && block && isEntryBlock(block) ? [[link.id, { subject: lesson.subject, lessonId: lesson.id, version: lesson.version, lessonTitle: lesson.title, block }] as const] : [];
  }));
}

/** The written answer for the grader. Checks that this reviewer may see the attempt. Never used on student pages. */
export async function markingFor(viewer: Viewer, attempt: AttemptSummary, block: EntryBlock): Promise<LessonFile["private"]["marking"][number] | undefined> {
  if (viewer.role !== "reviewer" || !(await attemptForReviewer(viewer.userId, attempt.id))) throw new StoreError("You do not have access to this submission.");
  const db = createServiceClient();
  const link = check(await db.from("question_attempts").select("lesson_draft_id").eq("id", attempt.id).single(), "link lookup") as { lesson_draft_id: string };
  const draft = check(await db.from("lesson_drafts").select("private").eq("id", link.lesson_draft_id).single(), "answer lookup") as { private: unknown };
  const parsed = lessonFileSchema.shape.private.safeParse(draft.private);
  return parsed.success ? parsed.data.marking.find((entry) => entry.questionId === block.question?.id) : undefined;
}

/** What a student sees about a graded activity: the newest answer they sent, and the newest feedback. */
export type SentAnswer = {
  answers: Record<string, string>;
  sentAt: string;
  /** False when the question has been reworded since. */
  current: boolean;
  feedback: { attempt: AttemptSummary; onNewest: boolean; reviewerName: string; isNew: boolean } | null;
};
export type Grading = { mayGrade: boolean; sent: Record<string, SentAnswer> };

/** The student's own sent answers in this lesson, by block. */
export async function getGrading(userId: string, lesson: PublicLesson): Promise<Grading> {
  const blocks = lesson.sections.flatMap((section) => section.blocks).filter(isEntryBlock).filter((block) => block.question);
  if (blocks.length === 0) return { mayGrade: false, sent: {} };
  const [consents, attempts, seen] = await Promise.all([getConsents(userId), listOwnAttempts(userId), getSeenReviewIds(userId)]);
  const sent: Grading["sent"] = {};
  const names = await reviewerNames(attempts.filter((attempt) => isLessonQuestionId(attempt.questionId)).flatMap((attempt) => attempt.humanReviews.map((review) => review.reviewerId)));
  for (const block of blocks) {
    const id = lessonQuestionId(lesson.subject, lesson.id, block.question!.id);
    const own = attempts.filter((attempt) => attempt.questionId === id).sort((a, b) => b.attemptNumber - a.attemptNumber);
    const newest = own[0];
    if (!newest) continue;
    const reviewed = own.find((attempt) => attempt.humanReviews.length > 0);
    const review = reviewed?.humanReviews[0];
    sent[block.id] = {
      answers: newest.answer.parts,
      sentAt: newest.submittedAt,
      current: newest.questionVersion === block.question!.version,
      feedback: reviewed && review ? { attempt: reviewed, onNewest: reviewed === newest, reviewerName: names.get(review.reviewerId) ?? "your teacher", isNew: reviewed === newest && seen !== null && !seen.has(review.id) } : null,
    };
  }
  return { mayGrade: consents.reviewer_access, sent };
}
