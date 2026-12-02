import "server-only";

import type { Viewer } from "@/lib/auth/viewer";
import { reviewQueue, reviewableLearners, type AttemptSummary } from "@/lib/attempts/store";
import { isPlacementQuestionId, latestAttemptByQuestion, type ReviewerQuestion } from "@/lib/placement/logic";
import { readMarksQuietly } from "@/lib/placement/read-marks";
import { chapterStates, resultEvents, reviewerQuestions } from "@/lib/placement/store";
import { buildReviewerLists } from "@/lib/placement/tracking";
import { unreadByQuestion } from "@/lib/replies/logic";
import { loadThreadsQuietly } from "@/lib/replies/store";

/**
 * David's Placement Test lists for one learner: To review, Graded, Not
 * answered, plus Placement threads with new messages. Reviewer only (the
 * store functions re-check access to this learner).
 */
export async function reviewerTracking(viewer: Viewer, learnerId: string, questions: ReviewerQuestion[], allAttempts?: AttemptSummary[]) {
  const [attempts, states, events, marks, threads] = await Promise.all([
    allAttempts ? Promise.resolve(allAttempts) : reviewQueue(viewer.userId),
    chapterStates(viewer, learnerId),
    resultEvents(viewer, learnerId),
    readMarksQuietly(viewer, learnerId),
    loadThreadsQuietly(viewer, learnerId),
  ]);
  const own = attempts.filter((attempt) => attempt.learnerId === learnerId && isPlacementQuestionId(attempt.questionId));
  const latest = latestAttemptByQuestion(own);
  const lists = buildReviewerLists({ questions, latest, reopenedAt: (chapter) => states.get(chapter)?.reopenedAt ?? null, events, marks });
  const placementReplies = (threads?.replies ?? []).filter((reply) => isPlacementQuestionId(reply.questionId));
  const unreadThreads = unreadByQuestion(placementReplies, viewer.userId, threads?.reads ?? new Map());
  return { attempts: own, latest, states, events, marks, threads, lists, unreadThreads };
}

/** Counts for the Review queue link and the Placement Results menu badge. Never throws. */
export async function placementReviewerSummary(viewer: Viewer) {
  try {
    if (viewer.role !== "reviewer") return null;
    const questions = await reviewerQuestions(viewer);
    if (!questions) return null;
    const [learners, attempts] = await Promise.all([reviewableLearners(viewer.userId), reviewQueue(viewer.userId)]);
    let toReview = 0;
    let graded = 0;
    let newAnswers = 0;
    for (const learnerId of learners) {
      const { lists } = await reviewerTracking(viewer, learnerId, questions, attempts);
      toReview += lists.toReview.length;
      graded += lists.graded.length;
      newAnswers += lists.toReview.filter((item) => item.isNew).length;
    }
    return { toReview, graded, newAnswers };
  } catch {
    return null;
  }
}
