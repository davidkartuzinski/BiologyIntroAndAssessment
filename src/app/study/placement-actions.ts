"use server";

import { refresh } from "next/cache";
import { StoreError, attemptsForQuestion, getDrafts, listOwnAttempts, saveDraft, submitAttempt } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import {
  answerLocked,
  isAnswered,
  isPlacementQuestionId,
  latestAttemptByQuestion,
  normalisePlacementAnswer,
  sameAnswer,
  type PlacementAnswer,
} from "@/lib/placement/logic";
import { addChapterEvent, chapterStates, findPlacementQuestion, learnerQuestions, learnerVisibleChapters } from "@/lib/placement/store";

export type PlacementResult = { ok: boolean; message: string; at?: string };

/** Learner actions only. Reviewer actions, which may read answer keys, live in a separate reviewer-only file. */
function failure(error: unknown): PlacementResult {
  if (error instanceof StoreError) return { ok: false, message: error.message };
  console.error("[placement-action] unexpected error", error);
  return { ok: false, message: "Something went wrong. Your answers on this page have not been lost; please try again." };
}

const chapterNumber = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 21 ? n : null;
};

// Learner ---------------------------------------------------------------------

/** Is this one answer final? (Submitted on its own or with the chapter, and not reopened since.) */
async function isLocked(viewer: Awaited<ReturnType<typeof getViewer>>, question: { id: string; chapter: number }) {
  const [states, attempts] = await Promise.all([chapterStates(viewer, viewer.userId), attemptsForQuestion(viewer.userId, question.id)]);
  const state = states.get(question.chapter);
  const latestAttempt = attempts.at(-1);
  return answerLocked(state?.submitted ?? false, latestAttempt?.submittedAt, state?.reopenedAt ?? null);
}

/** Saves one answer as a private draft (David never sees drafts). Refused once that answer is submitted. */
export async function savePlacementAnswerAction(payload: { questionId: string; text?: string; parts?: Record<string, string>; choice?: string }): Promise<PlacementResult> {
  try {
    const viewer = await getViewer();
    if (viewer.role !== "learner") return { ok: false, message: "Only the learner account can answer the placement test." };
    const question = await findPlacementQuestion(String(payload.questionId));
    if (!question) return { ok: false, message: "Unknown question." };
    if (!(await learnerVisibleChapters(viewer, viewer.userId)).has(question.chapter)) return { ok: false, message: "This chapter is not open yet." };
    if (await isLocked(viewer, question)) return { ok: false, message: "This answer has been submitted, so it is locked." };
    const normalised = normalisePlacementAnswer(payload, question);
    if (!normalised.ok) return { ok: false, message: normalised.message };
    await saveDraft({
      userId: viewer.userId,
      questionId: question.id,
      questionVersion: question.version,
      contentVersion: 1,
      answer: normalised.answer,
      assistance: null, // support used is not asked on the placement test
      unclearWords: "",
    });
    return { ok: true, message: "Saved.", at: new Date().toISOString() };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Submits ONE answer: its saved draft becomes an attempt, which reaches the
 * reviewer's queue straight away as "New answer". The answer is then locked
 * until the reviewer reopens the chapter.
 */
export async function submitPlacementAnswerAction(questionId: string): Promise<PlacementResult> {
  try {
    const viewer = await getViewer();
    if (viewer.role !== "learner") return { ok: false, message: "Only the learner account can answer the placement test." };
    const question = await findPlacementQuestion(String(questionId));
    if (!question) return { ok: false, message: "Unknown question." };
    if (!(await learnerVisibleChapters(viewer, viewer.userId)).has(question.chapter)) return { ok: false, message: "This chapter is not open yet." };
    if (await isLocked(viewer, question)) return { ok: false, message: "This answer has already been submitted." };
    const answer = (await getDrafts(viewer.userId)).get(question.id)?.answer as PlacementAnswer | undefined;
    if (!isAnswered(answer, question)) return { ok: false, message: "Write or choose an answer first (you can choose “I don't know”)." };
    await submitAttempt({ userId: viewer.userId, questionId: question.id, questionVersion: question.version, contentVersion: 1, answer: answer!, assistance: null, unclearWords: "" });
    refresh();
    return { ok: true, message: "Answer submitted. David can now review it." };
  } catch (error) {
    return failure(error);
  }
}

/**
 * Submits a chapter (optional final step): every question must have an answer (or "I don't know").
 * Creates an attempt for each question whose answer is new or changed, then
 * locks the chapter. Results stay hidden until David releases them.
 */
export async function submitChapterAction(chapterValue: number): Promise<PlacementResult> {
  try {
    const viewer = await getViewer();
    if (viewer.role !== "learner") return { ok: false, message: "Only the learner account can submit the placement test." };
    const chapter = chapterNumber(chapterValue);
    if (!chapter) return { ok: false, message: "Unknown chapter." };
    if (!(await learnerVisibleChapters(viewer, viewer.userId)).has(chapter)) return { ok: false, message: "This chapter is not open yet." };
    const [questions, drafts, attempts, states] = await Promise.all([learnerQuestions(), getDrafts(viewer.userId), listOwnAttempts(viewer.userId), chapterStates(viewer, viewer.userId)]);
    const inChapter = (questions ?? []).filter((question) => question.chapter === chapter);
    if (inChapter.length === 0) return { ok: false, message: "This chapter has no questions yet." };
    if (states.get(chapter)?.submitted) return { ok: false, message: "This chapter is already submitted." };
    const missing = inChapter.filter((question) => !isAnswered(drafts.get(question.id)?.answer, question));
    if (missing.length) {
      return { ok: false, message: `Answer every question first (you can choose “I don't know”). Still to answer: ${missing.map((question) => `Q${question.position}`).join(", ")}.` };
    }
    const latest = latestAttemptByQuestion(attempts.filter((attempt) => isPlacementQuestionId(attempt.questionId)));
    for (const question of inChapter) {
      const answer: PlacementAnswer = drafts.get(question.id)!.answer;
      if (latest.get(question.id) && sameAnswer(latest.get(question.id)!.answer, answer)) continue; // unchanged since the last submission
      await submitAttempt({ userId: viewer.userId, questionId: question.id, questionVersion: question.version, contentVersion: 1, answer, assistance: null, unclearWords: "" });
    }
    await addChapterEvent(viewer, viewer.userId, chapter, "submitted");
    refresh();
    return { ok: true, message: "Chapter submitted. Each result appears here once David has reviewed that answer." };
  } catch (error) {
    return failure(error);
  }
}
