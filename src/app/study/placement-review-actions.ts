"use server";

import { refresh } from "next/cache";
import type { PlacementResult } from "@/app/study/placement-actions";
import { NewerAttemptError, StoreError, addHumanReview, attemptsForQuestion, listOwnAttempts } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import { answerKeys } from "@/lib/placement/answer-keys";
import { answerLocked, confirmableMatches, latestAttemptByQuestion } from "@/lib/placement/logic";
import { addChapterEvent, addResultEvent, chapterStates, reviewerQuestions, setChapterVisibility } from "@/lib/placement/store";

/** Reviewer-only Placement Test actions. Never import this file from learner pages or components. */

function failure(error: unknown): PlacementResult {
  if (error instanceof StoreError) return { ok: false, message: error.message };
  console.error("[placement-review-action] unexpected error", error);
  return { ok: false, message: "Something went wrong. Nothing was changed; please try again." };
}

const chapterNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 21 ? n : null;
};

// Reviewer ----------------------------------------------------------------------

async function reviewer() {
  const viewer = await getViewer();
  if (viewer.role !== "reviewer") throw new StoreError("Only the reviewer can do this.");
  return viewer;
}

/** Reviews, as Correct, every unreviewed multiple-choice answer in the chapter that matches the key. An explicit action. */
export async function confirmMatchesAction(learnerId: string, chapterValue: number): Promise<PlacementResult> {
  try {
    const viewer = await reviewer();
    const chapter = chapterNumber(chapterValue);
    if (!chapter) return { ok: false, message: "Unknown chapter." };
    const questions = ((await reviewerQuestions(viewer)) ?? []).filter((question) => question.chapter === chapter);
    const keys = await answerKeys(viewer, questions.map((question) => ({ id: question.id, version: question.version })));
    const attempts = (await Promise.all(questions.map((question) => attemptsForQuestion(String(learnerId), question.id)))).flat();
    const toConfirm = confirmableMatches(questions, latestAttemptByQuestion(attempts), keys);
    let confirmed = 0;
    for (const attempt of toConfirm) {
      try {
        await addHumanReview(viewer.userId, attempt.id, "clear", ""); // Correct; access and "latest attempt" are re-checked
        confirmed += 1;
      } catch (error) {
        if (!(error instanceof NewerAttemptError)) throw error;
      }
    }
    refresh();
    return { ok: true, message: confirmed ? `Confirmed ${confirmed} answer${confirmed === 1 ? "" : "s"} that match the key as Correct.` : "Nothing to confirm: no unreviewed answers match the key." };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Withdraws one result so the learner no longer sees it, or shows it again.
 * Adds a history row; nothing is edited or deleted. A new review also shows it again.
 */
export async function setResultVisibilityAction(attemptId: string, visible: boolean): Promise<PlacementResult> {
  try {
    const viewer = await reviewer();
    if (!/^[0-9a-f-]{36}$/i.test(String(attemptId))) return { ok: false, message: "Unknown answer." };
    await addResultEvent(viewer, String(attemptId), visible ? "shown" : "withdrawn");
    refresh();
    return { ok: true, message: visible ? "Result shown to Lauren again." : "Result withdrawn. Lauren no longer sees it." };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Shows or hides one chapter for one learner (0010). Adds a history row;
 * nothing is edited or deleted. Hidden is the default.
 */
export async function setChapterVisibilityAction(learnerId: string, chapterValue: number, visible: boolean): Promise<PlacementResult> {
  try {
    const viewer = await reviewer();
    const chapter = chapterNumber(chapterValue);
    if (!chapter) return { ok: false, message: "Unknown chapter." };
    if (visible && !((await reviewerQuestions(viewer)) ?? []).some((question) => question.chapter === chapter)) {
      return { ok: false, message: "This chapter has no questions yet, so there is nothing to show." };
    }
    await setChapterVisibility(viewer, String(learnerId), chapter, Boolean(visible));
    refresh();
    return { ok: true, message: visible ? "Chapter is now visible to this learner." : "Chapter is now hidden from this learner." };
  } catch (error) {
    return failure(error);
  }
}

/** Unlocks a submitted chapter so the learner can change answers. Earlier attempts and reviews are kept. */
export async function reopenChapterAction(learnerId: string, chapterValue: number): Promise<PlacementResult> {
  try {
    const viewer = await reviewer();
    const chapter = chapterNumber(chapterValue);
    if (!chapter) return { ok: false, message: "Unknown chapter." };
    const state = (await chapterStates(viewer, String(learnerId))).get(chapter); // also checks access to this learner
    const chapterIds = new Set(((await reviewerQuestions(viewer)) ?? []).filter((question) => question.chapter === chapter).map((question) => question.id));
    const latest = latestAttemptByQuestion((await listOwnAttempts(String(learnerId))).filter((attempt) => chapterIds.has(attempt.questionId)));
    const anyLocked = [...latest.values()].some((attempt) => answerLocked(state?.submitted ?? false, attempt.submittedAt, state?.reopenedAt ?? null));
    if (!anyLocked) return { ok: false, message: "No submitted answers in this chapter to reopen." };
    await addChapterEvent(viewer, String(learnerId), chapter, "reopened");
    refresh();
    return { ok: true, message: "Chapter reopened. Lauren can change her answers and submit again." };
  } catch (error) {
    return failure(error);
  }
}
