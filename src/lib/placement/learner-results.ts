import "server-only";

import { getSeenReviewIds, listOwnAttempts, type AttemptSummary } from "@/lib/attempts/store";
import type { Viewer } from "@/lib/auth/viewer";
import { isPlacementQuestionId, latestAttemptByQuestion, resultVisible } from "@/lib/placement/logic";
import { readMarksQuietly } from "@/lib/placement/read-marks";
import { chapterStates, learnerQuestions, learnerVisibleChapters, resultEvents } from "@/lib/placement/store";
import { isNewItem } from "@/lib/placement/tracking";

/**
 * Which of the learner's placement results she may see, and which of those
 * are new to her (until she marks them read). Uses only outcomes and review
 * ids — never answer keys or David's notes.
 */
export async function learnerPlacementResults(viewer: Viewer, attempts?: AttemptSummary[]) {
  const [allQuestions, own, states, events, seen, chapters, marks] = await Promise.all([
    learnerQuestions(),
    attempts ? Promise.resolve(attempts) : listOwnAttempts(viewer.userId),
    chapterStates(viewer, viewer.userId),
    resultEvents(viewer, viewer.userId),
    getSeenReviewIds(viewer.userId),
    learnerVisibleChapters(viewer, viewer.userId),
    readMarksQuietly(viewer, viewer.userId),
  ]);
  // Only chapters visible to her (0010); hidden chapters never show results or "new" marks.
  const questions = allQuestions ? allQuestions.filter((question) => chapters.has(question.chapter)) : allQuestions;
  const chapterOf = new Map((questions ?? []).map((question) => [question.id, question.chapter]));
  const latest = latestAttemptByQuestion(own.filter((attempt) => isPlacementQuestionId(attempt.questionId)));
  /** question id -> newest review id, for results she can see now */
  const visible = new Map<string, string>();
  for (const [questionId, attempt] of latest) {
    if (!chapterOf.has(questionId)) continue; // chapter hidden from her (0010)
    if (!resultVisible(attempt.humanReviews, events.get(attempt.id) ?? [])) continue;
    const newest = [...attempt.humanReviews].sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))[0];
    if (newest) visible.set(questionId, newest.id);
  }
  // New until she presses "Mark as read" (0011). Results seen before that existed (feedback_views) stay read.
  // A re-grade is a new review id, so it is new again.
  const unseen = [...visible.entries()]
    .filter(([, reviewId]) => isNewItem(marks, "result", reviewId, seen?.has(reviewId) ?? false))
    .map(([questionId, reviewId]) => ({ questionId, reviewId }));
  return { questions, latest, states, events, visible, unseen, chapters };
}

/** Count of newly visible placement results, for the Placement Test menu dot. Never throws. */
export async function unseenPlacementResultCount(viewer: Viewer) {
  if (viewer.role !== "learner") return 0;
  return learnerPlacementResults(viewer).then((results) => results.unseen.length).catch(() => 0);
}
