import "server-only";

import { cache } from "react";
import { getCourse } from "@/lib/content";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  DEFAULT_SUBJECT,
  entryFromDefault,
  planDefaultSeed,
  validateEntry,
  type DefaultTerm,
  addMeanings,
  detailsOf,
  meaningsOf,
  type GlossaryEntry,
  type GlossaryMeaning,
  type MeaningDetails,
} from "@/lib/glossary/logic";
import type { CheckedWord } from "@/lib/glossary/check";
import { canonical } from "@/lib/lessons/canonical.ts";
import { planWords, type LessonWord } from "@/lib/lessons/words";

export class GlossaryError extends Error {}

type Row = {
  id: string;
  /** Missing until script 0020 is run. */
  subject?: string;
  term: string;
  definition: string;
  /** These two are missing until script 0021 is run. */
  definition_from?: string | null;
  other_meanings?: GlossaryMeaning[];
  /** These three are missing until script 0022 is run. */
  details?: MeaningDetails;
  origin?: string | null;
  reviewed_at?: string | null;
  aliases: string[] | null;
  active: boolean;
  is_default: boolean;
  default_term: string | null;
  default_definition: string | null;
  default_aliases: string[] | null;
  updated_by: string | null;
  updated_at: string | null;
};

const toEntry = (row: Row): GlossaryEntry => ({
  id: row.id,
  subject: row.subject ?? DEFAULT_SUBJECT,
  term: row.term,
  definition: row.definition,
  definitionFrom: row.definition_from ?? null,
  details: row.details ?? {},
  otherMeanings: row.other_meanings ?? [],
  origin: row.origin ?? null,
  reviewedAt: row.reviewed_at ?? null,
  aliases: row.aliases ?? [],
  active: row.active,
  isDefault: row.is_default,
  defaultTerm: row.default_term,
  defaultDefinition: row.default_definition,
  defaultAliases: row.default_aliases,
  updatedBy: row.updated_by,
  updatedAt: row.updated_at,
});

const toRow = (entry: GlossaryEntry) => ({
  id: entry.id,
  term: entry.term,
  definition: entry.definition,
  aliases: entry.aliases,
  active: entry.active,
  is_default: entry.isDefault,
  default_term: entry.defaultTerm,
  default_definition: entry.defaultDefinition,
  default_aliases: entry.defaultAliases,
  updated_by: entry.updatedBy,
  updated_at: entry.updatedAt,
});

/** The course content's vocabulary is the default glossary. */
export function defaultTerms(): DefaultTerm[] {
  return getCourse().units.flatMap((unit) => unit.vocabulary.map((term) => ({ id: term.id, term: term.term, definition: term.definition, aliases: term.aliases })));
}

function missingTable(error: { code?: string; message: string } | null) {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /glossary_entries/.test(error.message)));
}

export type GlossaryLoad = { entries: GlossaryEntry[]; source: "database" | "defaults"; note?: string; /** False until script 0022 is run. */ complete: boolean };

/**
 * Current glossary, read fresh on each request (no rebuild needed after edits).
 * Falls back to the course defaults when the database or table is not ready.
 */
export const loadGlossary = cache(async (): Promise<GlossaryLoad> => {
  const defaults = defaultTerms();
  const fallback = (note: string): GlossaryLoad => ({ entries: defaults.map(entryFromDefault), source: "defaults", note, complete: false });
  if (!isSupabaseConfigured()) return fallback("Saving is not connected, so the built-in definitions are shown.");
  const client = createServiceClient();
  const result = await client.from("glossary_entries").select("*").order("term");
  if (missingTable(result.error)) return fallback("The glossary table has not been created yet (migration 0005).");
  if (result.error) {
    console.error(`[glossary] load failed: ${result.error.message}`);
    return fallback("The glossary could not be loaded, so the built-in definitions are shown.");
  }
  const rows = result.data as Row[];
  let entries = rows.map(toEntry);
  const { toInsert } = planDefaultSeed(entries, defaults);
  if (toInsert.length > 0) {
    // ignoreDuplicates: never overwrite an existing (possibly edited) entry.
    const seeded = await client.from("glossary_entries").upsert(toInsert.map(toRow), { onConflict: "id", ignoreDuplicates: true });
    if (seeded.error) console.error(`[glossary] seeding failed: ${seeded.error.message}`);
    else entries = [...entries, ...toInsert].sort((a, b) => a.term.localeCompare(b.term));
  }
  return { entries, source: "database", complete: rows.length === 0 || "details" in rows[0] };
});

/** Reviewer page only: refresh the stored default wording without touching live text. */
export async function refreshDefaultWording() {
  if (!isSupabaseConfigured()) return;
  const { entries, source } = await loadGlossary();
  if (source !== "database") return;
  const { defaultUpdates } = planDefaultSeed(entries, defaultTerms());
  const client = createServiceClient();
  for (const update of defaultUpdates) {
    await client
      .from("glossary_entries")
      .update({ default_term: update.defaultTerm, default_definition: update.defaultDefinition, default_aliases: update.defaultAliases })
      .eq("id", update.id);
  }
}

/** A word can stand in the glossary of several subjects, each with its own meanings. */
const inSubject = (entries: GlossaryEntry[], subject: string) => entries.filter((entry) => entry.subject === subject);

async function writable() {
  const { entries, source, complete } = await loadGlossary();
  if (source !== "database") throw new GlossaryError("The glossary cannot be edited until migration 0005 has been applied.");
  return { entries, complete };
}
const writableEntries = async () => (await writable()).entries;

function slug(term: string) {
  const base = term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "term";
  return `${base}-${crypto.randomUUID().slice(0, 6)}`;
}

const failedSave = (error: { code?: string; message: string }) => {
  if (error.code !== "23505") console.error(`[glossary] save failed: ${error.message}`);
  return new GlossaryError(error.code === "23505" ? "That word is already in the glossary." : "The entry could not be saved.");
};

/** Saving a word also says that it was looked at, so it counts as reviewed. */
export async function saveEntry(reviewerId: string, word: CheckedWord): Promise<string> {
  const { entries, complete } = await writable();
  const { id, subject, term, aliases, origin, active } = word;
  const before = entries.find((entry) => entry.id === id);
  if (id && !before) throw new GlossaryError("That entry no longer exists.");
  // A meaning that a person leaves as it is stays with its lesson. A changed one is theirs.
  const known: GlossaryMeaning[] = before ? [{ ...meaningsOf(before)[0], from: before.definitionFrom ?? undefined }, ...before.otherMeanings] : [];
  const fromOf = (meaning: GlossaryMeaning) => known.find((other) => other.definition === meaning.definition && canonical(detailsOf(other)) === canonical(detailsOf(meaning)))?.from;
  const [first, ...others] = word.meanings.map((meaning) => ({ from: fromOf(meaning), meaning }));
  const errors = validateEntry({ id, term, definition: first.meaning.definition, aliases, otherMeanings: others.map(({ meaning }) => meaning.definition) }, inSubject(entries, subject));
  if (errors.length) throw new GlossaryError(errors.join(" "));
  const details = detailsOf(first.meaning);
  if (!complete && (origin || Object.keys(details).length > 0)) throw new GlossaryError("Example sentences, notes, pictures and word origins need database script 0022, which has not been run yet. Nothing was saved.");
  const now = new Date().toISOString();
  const row = {
    subject, term, definition: first.meaning.definition, definition_from: first.from ?? null, aliases, active,
    other_meanings: others.map(({ meaning, from }) => ({ ...meaning, ...(from ? { from } : {}) })),
    ...(complete ? { details, origin: origin || null, reviewed_at: now } : {}),
    updated_by: reviewerId, updated_at: now,
  };
  const table = createServiceClient().from("glossary_entries");
  if (before) {
    const { error } = await table.update(row).eq("id", before.id);
    if (error) throw failedSave(error);
    return before.id;
  }
  const fresh = slug(term);
  const { error } = await table.insert({ id: fresh, is_default: false, ...row });
  if (error) throw failedSave(error);
  return fresh;
}

/** Says that a word is right as it stands. */
export async function markReviewed(id: string) {
  const { entries, complete } = await writable();
  if (!complete) throw new GlossaryError("Marking words as reviewed needs database script 0022, which has not been run yet.");
  if (!entries.some((entry) => entry.id === id)) throw new GlossaryError("That entry no longer exists.");
  const { error } = await createServiceClient().from("glossary_entries").update({ reviewed_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new GlossaryError("The change could not be saved.");
}

/** Adds the words and meanings of a published lesson to the glossary of its subject. */
export async function addWords(administratorId: string, lesson: { subject: string; id: string }, words: LessonWord[]): Promise<{ added: string[]; changed: string[]; refused: string[] }> {
  const { entries, complete } = await writable();
  const { add, change, refused } = planWords(words, inSubject(entries, lesson.subject), lesson.id);
  const client = createServiceClient();
  const by = { updated_by: administratorId, updated_at: new Date().toISOString() };
  const rows = add.map(({ term, definition, details = {}, origin, aliases, others }) => ({ id: slug(term), subject: lesson.subject, term, definition, definition_from: lesson.id, other_meanings: addMeanings([], others, definition, lesson.id), aliases, active: true, is_default: false, ...(complete ? { details, origin: origin ?? null } : {}), ...by }));
  const results = [
    ...(rows.length > 0 ? [await client.from("glossary_entries").insert(rows)] : []),
    ...(await Promise.all(change.map(({ id, definition, details, origin, otherMeanings }) => client.from("glossary_entries").update({ definition, other_meanings: otherMeanings, ...(complete ? { details, origin, reviewed_at: null } : {}), ...by }).eq("id", id)))),
  ];
  const failed = results.find((result) => result.error);
  if (failed?.error) {
    console.error(`[glossary] adding lesson words failed: ${failed.error.message}`);
    throw new GlossaryError("The lesson's words could not all be added to the glossary. Hide the lesson and publish it again to retry.");
  }
  return { added: add.map((word) => word.term), changed: change.map((word) => word.term), refused };
}

export async function setEntryActive(reviewerId: string, id: string, active: boolean) {
  const entries = await writableEntries();
  if (!entries.some((entry) => entry.id === id)) throw new GlossaryError("That entry no longer exists.");
  const result = await createServiceClient()
    .from("glossary_entries")
    .update({ active, updated_by: reviewerId, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (result.error) throw new GlossaryError("The change could not be saved.");
}

export async function restoreDefault(reviewerId: string, id: string) {
  const entries = await writableEntries();
  const entry = entries.find((candidate) => candidate.id === id);
  if (!entry?.isDefault || !entry.defaultTerm || !entry.defaultDefinition) throw new GlossaryError("This entry has no default wording to restore.");
  const restored = { id, term: entry.defaultTerm, definition: entry.defaultDefinition, aliases: entry.defaultAliases ?? [] };
  const errors = validateEntry(restored, inSubject(entries, entry.subject));
  if (errors.length) throw new GlossaryError(`The default cannot be restored: ${errors.join(" ")}`);
  const result = await createServiceClient()
    .from("glossary_entries")
    .update({ term: restored.term, definition: restored.definition, definition_from: null, aliases: restored.aliases, updated_by: reviewerId, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (result.error) throw new GlossaryError("The default could not be restored.");
}
