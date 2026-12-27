import "server-only";

import { TEACHING_PATTERNS, type PatternSlug } from "@/content/teaching-patterns/schema.ts";
import { GlossaryError, loadGlossary } from "@/lib/glossary/store";
import { meaningsOf, normalizeWord, type GlossaryEntry } from "@/lib/glossary/logic";
import type { LessonFile } from "@/lib/lessons/format";
import { getDraft, LessonStoreError, submitDraft } from "@/lib/lessons/store";
import { listWorking } from "@/lib/lessons/working-store";
import { sameMeaning, updateWords, WORD_PATTERNS, type StudiedWord, type WordSpot } from "@/lib/lessons/words";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

/**
 * Where lessons teach a word of the glossary, and putting a changed meaning
 * into them (migration 0022). A lesson keeps its own copy of every meaning, so
 * a change in the glossary reaches it only here. The caller must already be
 * checked as an Administrator. Nothing here reaches a student: a changed
 * lesson becomes a new draft, which is published separately.
 */

export type PlaceInLesson = WordSpot & {
  pattern: string;
  section: string;
  definition: string;
  /** The meaning of the glossary that it already has, counted from 0. Null when it says something else. */
  has: number | null;
};
export type LessonPlace = {
  id: string;
  title: string;
  version: number;
  /** The version students read now. */
  shown: boolean;
  /** Not the newest saved version, so it can't be changed any more. */
  old: boolean;
  /** Someone is still writing in it. */
  unfinished: boolean;
  spots: PlaceInLesson[];
};

type Row = { lesson_id: string; title: string; version: number; newest: boolean; shown: boolean; section_title: string; block_id: string; pattern: PatternSlug; term: StudiedWord };

function fail(action: string, error: { code?: string; message: string }): never {
  if (error.code === "PGRST202" || error.code === "42883") throw new GlossaryError("Showing where words are taught needs database script 0022, which has not been run yet.");
  console.error(`[glossary] ${action} failed: ${error.message}`);
  throw new GlossaryError("The lessons could not be read. Please try again.");
}

/** The words that lessons teach, by subject, or null when that can't be told. */
export async function taughtWords(): Promise<Record<string, string[]> | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await createServiceClient().rpc("taught_words", { p_site: site.id, p_patterns: WORD_PATTERNS });
  if (!error) return data as Record<string, string[]>;
  if (error.code !== "PGRST202") console.error(`[glossary] taught words failed: ${error.message}`);
  return null;
}

async function entryOf(id: string): Promise<GlossaryEntry> {
  const entry = (await loadGlossary()).entries.find((candidate) => candidate.id === id);
  if (!entry) throw new GlossaryError("That entry no longer exists.");
  return entry;
}

export async function lessonsTeaching(entryId: string): Promise<LessonPlace[]> {
  const entry = await entryOf(entryId);
  const meanings = meaningsOf(entry);
  const words = [...new Set([entry.term, ...entry.aliases].map(normalizeWord))];
  const [{ data, error }, working] = await Promise.all([
    createServiceClient().rpc("word_places", { p_site: site.id, p_subject: entry.subject, p_words: words, p_patterns: WORD_PATTERNS }),
    listWorking(),
  ]);
  if (error) fail("word places", error);
  const lessons = new Map<string, LessonPlace>();
  for (const row of data as Row[]) {
    const key = `${row.lesson_id}/${row.version}`;
    const lesson = lessons.get(key) ?? {
      id: row.lesson_id, title: row.title, version: row.version, shown: row.shown, old: !row.newest,
      unfinished: working.some((copy) => copy.subject === entry.subject && copy.id === row.lesson_id), spots: [],
    };
    lessons.set(key, lesson);
    const spot = { blockId: row.block_id, termId: row.term.id, pattern: TEACHING_PATTERNS[row.pattern].name, section: row.section_title };
    lesson.spots.push(
      { ...spot, definition: row.term.definition, has: sameMeaning(row.term, meanings, entry.origin, true) },
      ...(row.term.otherMeanings ?? []).map((other) => ({ ...spot, meaningId: other.id, definition: other.definition, has: sameMeaning(other, meanings, entry.origin, false) })),
    );
  }
  return [...lessons.values()];
}

/** For each place, which meaning of the glossary goes there. "definition" is its text, so that a change made meanwhile is noticed. */
export type LessonUpdate = { id: string; version: number; spots: (WordSpot & { definition: string })[] };
export type LessonUpdated = { id: string; title: string } & ({ ok: true; version: number } | { ok: false; message: string });

async function updateLesson(userId: string, entry: GlossaryEntry, update: LessonUpdate, unfinished: boolean): Promise<LessonUpdated> {
  const draft: LessonFile | null = await getDraft("lesson", entry.subject, update.id);
  const lesson = { id: update.id, title: draft?.title ?? update.id };
  if (unfinished) return { ...lesson, ok: false, message: "Someone is still writing in this lesson, so it was left alone. Change the meaning there, or finish that version first." };
  if (!draft || draft.version !== update.version) return { ...lesson, ok: false, message: "This lesson was changed in the meantime. Look at it again first." };
  const meanings = meaningsOf(entry);
  const changes = update.spots.map(({ definition, ...spot }) => ({ ...spot, meaning: meanings.find((meaning) => meaning.definition === definition) }));
  if (changes.some((change) => !change.meaning)) return { ...lesson, ok: false, message: "This word was changed in the meantime. Reload the page." };
  const changed = updateWords(draft, changes.map((change) => ({ ...change, meaning: { ...change.meaning!, origin: entry.origin ?? undefined } })));
  if (!changed) return { ...lesson, ok: false, message: "The word is not in this lesson any more." };
  const version = draft.version + 1;
  const result = await submitDraft("lesson", { ...changed, version }, { userId }, false);
  if ("issues" in result) return { ...lesson, ok: false, message: `This lesson could not be changed: ${result.issues[0]?.message ?? "it no longer fits the lesson format"}.` };
  return { ...lesson, ok: true, version };
}

/** Makes one new draft of each lesson. A lesson that can't be changed is told, and doesn't stop the others. */
export async function updateLessons(userId: string, entryId: string, updates: LessonUpdate[]): Promise<LessonUpdated[]> {
  const [entry, working] = await Promise.all([entryOf(entryId), listWorking()]);
  return Promise.all(updates.map((update) => updateLesson(userId, entry, update, working.some((copy) => copy.subject === entry.subject && copy.id === update.id)).catch((error: unknown): LessonUpdated => {
    if (!(error instanceof LessonStoreError)) console.error("[glossary] lesson update failed", error);
    return { id: update.id, title: update.id, ok: false, message: error instanceof LessonStoreError ? error.message : "This lesson could not be changed. Please try again." };
  })));
}
