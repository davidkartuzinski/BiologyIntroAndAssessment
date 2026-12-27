"use server";

import { refresh } from "next/cache";
import { StoreError } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import { saveEntry, sendEntry } from "@/lib/lessons/published";
import { LessonStoreError } from "@/lib/lessons/store";

export type EntryResult = { ok: true; savedAt: string } | { ok: false; message: string };

type EntryInput = { subject: string; lessonId: string; version: number; blockId: string; answers: Record<string, string> };
const read = (input: EntryInput) => ({ subject: String(input.subject), lessonId: String(input.lessonId), version: Number(input.version), blockId: String(input.blockId), answers: input.answers });

export async function saveEntryAction(input: EntryInput): Promise<EntryResult> {
  const viewer = await getViewer();
  if (viewer.role !== "learner") return { ok: false, message: "Only a student account can save work." };
  try {
    const savedAt = await saveEntry(viewer.userId, read(input));
    return { ok: true, savedAt };
  } catch (error) {
    if (error instanceof LessonStoreError) return { ok: false, message: error.message };
    console.error("[lesson entry] unexpected error", error);
    return { ok: false, message: "Your last change was not saved. It is still on this page." };
  }
}

/** Saves the answer, then sends it for grading. */
export async function sendEntryAction(input: EntryInput): Promise<{ ok: true } | { ok: false; message: string }> {
  const viewer = await getViewer();
  if (viewer.role !== "learner") return { ok: false, message: "Only a student account can send answers." };
  try {
    await sendEntry(viewer.userId, read(input));
    refresh();
    return { ok: true };
  } catch (error) {
    if (error instanceof LessonStoreError || error instanceof StoreError) return { ok: false, message: error.message };
    console.error("[lesson answer] unexpected error", error);
    return { ok: false, message: "Your answer was not sent. It is still on this page, so please try again." };
  }
}
