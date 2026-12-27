"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth/viewer";
import { checkWord, type WordInput } from "@/lib/glossary/check";
import { lessonsTeaching, updateLessons, type LessonPlace, type LessonUpdate, type LessonUpdated } from "@/lib/glossary/lessons";
import { GlossaryError, markReviewed, restoreDefault, saveEntry, setEntryActive } from "@/lib/glossary/store";
import { LessonStoreError } from "@/lib/lessons/store";
import { subjects } from "@/site/site";

export type GlossaryResult = { ok: true; message: string; id?: string } | { ok: false; message: string };

async function reviewer() {
  const viewer = await getViewer();
  if (!viewer.administrator) throw new GlossaryError("Only an administrator can change the glossary.");
  return viewer;
}

function failure(error: unknown): GlossaryResult {
  if (error instanceof GlossaryError) return { ok: false, message: error.message };
  console.error("[glossary action] unexpected error", error);
  return { ok: false, message: "The change could not be saved. Please try again." };
}

export async function saveGlossaryEntryAction(input: WordInput): Promise<GlossaryResult> {
  try {
    const viewer = await reviewer();
    const checked = checkWord(input);
    if (!checked.ok) return checked;
    if (!subjects.some((known) => known.id === checked.word.subject)) throw new GlossaryError("Choose a subject.");
    const id = await saveEntry(viewer.userId, checked.word);
    refresh();
    return { ok: true, message: "Saved. Students of this subject see it on the next page they open.", id };
  } catch (error) {
    return failure(error);
  }
}

export async function markReviewedAction(id: string): Promise<GlossaryResult> {
  try {
    await reviewer();
    await markReviewed(String(id));
    refresh();
    return { ok: true, message: "Marked as reviewed." };
  } catch (error) {
    return failure(error);
  }
}

export async function wordLessonsAction(id: string): Promise<{ ok: true; lessons: LessonPlace[] } | { ok: false; message: string }> {
  try {
    await reviewer();
    return { ok: true, lessons: await lessonsTeaching(String(id)) };
  } catch (error) {
    if (error instanceof GlossaryError || error instanceof LessonStoreError) return { ok: false, message: error.message };
    console.error("[glossary action] lessons failed", error);
    return { ok: false, message: "The lessons could not be read. Please try again." };
  }
}

const updatesSchema = z.array(z.object({
  id: z.string().max(80),
  version: z.number().int().positive(),
  spots: z.array(z.object({ blockId: z.string().max(80), termId: z.string().max(80), meaningId: z.string().max(80).optional(), definition: z.string().max(1000) })).min(1).max(200),
})).min(1).max(100);

/** Puts the chosen meanings into lessons, as new drafts. Students see nothing until a draft is published. */
export async function updateLessonsAction(id: string, updates: LessonUpdate[]): Promise<{ ok: true; lessons: LessonUpdated[] } | { ok: false; message: string }> {
  try {
    const viewer = await reviewer();
    const checked = updatesSchema.safeParse(updates);
    if (!checked.success) throw new GlossaryError("Choose a lesson to update.");
    const lessons = await updateLessons(viewer.userId, String(id), checked.data);
    refresh();
    return { ok: true, lessons };
  } catch (error) {
    if (error instanceof GlossaryError || error instanceof LessonStoreError) return { ok: false, message: error.message };
    console.error("[glossary action] lesson update failed", error);
    return { ok: false, message: "The lessons could not be updated. Please try again." };
  }
}

export async function setGlossaryActiveAction(id: string, active: boolean): Promise<GlossaryResult> {
  try {
    const viewer = await reviewer();
    await setEntryActive(viewer.userId, String(id), Boolean(active));
    refresh();
    return { ok: true, message: active ? "Entry activated." : "Entry deactivated. It can be activated again at any time." };
  } catch (error) {
    return failure(error);
  }
}

export async function restoreGlossaryDefaultAction(id: string): Promise<GlossaryResult> {
  try {
    const viewer = await reviewer();
    await restoreDefault(viewer.userId, String(id));
    refresh();
    return { ok: true, message: "Original default wording restored." };
  } catch (error) {
    return failure(error);
  }
}
