"use server";

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth/viewer";
import { lookUp } from "@/lib/dictionary/open-wordnet";
import { LessonStoreError } from "@/lib/lessons/store";
import type { FoundMeaning } from "@/lib/lessons/words";
import type { Problem } from "@/lib/lessons/working";
import { discardWorking, finishWorking, keepWorking, saveWorking, startLesson, WorkingCopyChangedError } from "@/lib/lessons/working-store";

type Failed = { ok: false; message: string; changedElsewhere?: boolean };
export type SaveResult = { ok: true; revision: number } | Failed;
export type FinishResult = { ok: true; version: number } | (Failed & { problems?: Problem[] });

async function administratorId() {
  const viewer = await getViewer();
  if (!viewer.administrator) throw new LessonStoreError("Only an administrator can write lessons.");
  return viewer.userId;
}

function failed(error: unknown): Failed {
  if (error instanceof LessonStoreError) return { ok: false, message: error.message, changedElsewhere: error instanceof WorkingCopyChangedError };
  console.error("[lesson editor] unexpected error", error);
  return { ok: false, message: "Something went wrong. Please try again." };
}

const editorPath = (subject: string, id: string) => `/study/review/lessons/edit/${encodeURIComponent(subject)}/${encodeURIComponent(id)}`;

export async function startLessonAction(_previous: { message: string }, form: FormData): Promise<{ message: string }> {
  const userId = await administratorId();
  const title = String(form.get("title") ?? "").trim();
  const subject = String(form.get("subject") ?? "");
  if (!title || title.length > 300) return { message: "Give the lesson a title of up to 300 characters." };
  let id: string;
  try {
    id = await startLesson(userId, subject, title);
  } catch (error) {
    return { message: failed(error).message };
  }
  redirect(editorPath(subject, id));
}

export async function saveWorkingAction(input: { lesson: unknown; revision: number | null; baseVersion: number }): Promise<SaveResult> {
  try {
    const userId = await administratorId();
    return { ok: true, revision: await saveWorking(userId, input.lesson, input.revision === null ? null : Number(input.revision), Number(input.baseVersion)) };
  } catch (error) {
    return failed(error);
  }
}

export async function finishLessonAction(input: { subject: string; id: string; revision: number }): Promise<FinishResult> {
  try {
    const userId = await administratorId();
    const result = await finishWorking(userId, String(input.subject), String(input.id), Number(input.revision));
    return result.ok ? result : { ok: false, message: "Some parts are not finished yet.", problems: result.problems };
  } catch (error) {
    return failed(error);
  }
}

/** Removes the unfinished copy. The saved versions stay as they are. */
export async function discardLessonAction(input: { subject: string; id: string; revision: number }): Promise<{ ok: true } | Failed> {
  try {
    await administratorId();
    await discardWorking(String(input.subject), String(input.id), Number(input.revision));
    return { ok: true };
  } catch (error) {
    return failed(error);
  }
}

/** Goes on with the writing after a newer version arrived, for example from the lesson API. */
export async function keepLessonAction(input: { subject: string; id: string; revision: number }): Promise<{ ok: true } | Failed> {
  try {
    const userId = await administratorId();
    await keepWorking(userId, String(input.subject), String(input.id), Number(input.revision));
    return { ok: true };
  } catch (error) {
    return failed(error);
  }
}

export type LookUpResult = { ok: true; word: string; meanings: FoundMeaning[] } | { ok: false; message: string };

/** Looks a word up in the open dictionary. */
export async function lookUpWordAction(raw: string): Promise<LookUpResult> {
  try {
    await administratorId();
    return { ok: true, ...(await lookUp(String(raw).slice(0, 80))) };
  } catch (error) {
    if (error instanceof LessonStoreError) return { ok: false, message: error.message };
    console.error("[open dictionary] look-up failed", error);
    return { ok: false, message: "The open dictionary can’t be reached. You can still write a meaning yourself." };
  }
}
