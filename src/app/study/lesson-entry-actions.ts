"use server";

import { getViewer } from "@/lib/auth/viewer";
import { saveEntry } from "@/lib/lessons/published";
import { LessonStoreError } from "@/lib/lessons/store";

export type EntryResult = { ok: true; savedAt: string } | { ok: false; message: string };

export async function saveEntryAction(input: { subject: string; lessonId: string; version: number; blockId: string; answers: Record<string, string> }): Promise<EntryResult> {
  const viewer = await getViewer();
  if (viewer.role !== "learner") return { ok: false, message: "Only a student account can save work." };
  try {
    const savedAt = await saveEntry(viewer.userId, { subject: String(input.subject), lessonId: String(input.lessonId), version: Number(input.version), blockId: String(input.blockId), answers: input.answers });
    return { ok: true, savedAt };
  } catch (error) {
    if (error instanceof LessonStoreError) return { ok: false, message: error.message };
    console.error("[lesson entry] unexpected error", error);
    return { ok: false, message: "Your last change was not saved. It is still on this page." };
  }
}
