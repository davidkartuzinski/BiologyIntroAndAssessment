/**
 * Shared glossary: pure matching, validation, and default-seeding rules.
 * No I/O here, so every rule is unit-tested.
 */

import type { PatternProps } from "../../content/teaching-patterns/schema.ts";

type Term = PatternProps<"learn-the-words-first">["terms"][number];
/** What a meaning can have beside its definition. The same as in "Learn the words first". */
export type MeaningDetails = Pick<Term, "examples" | "note" | "image">;
/** "from" is the lesson that gave it, so that a new version of that lesson can replace it. */
export type GlossaryMeaning = MeaningDetails & { definition: string; from?: string };

export type GlossaryEntry = {
  id: string;
  /** Only students of this subject find the word. */
  subject: string;
  term: string;
  /** The first meaning. Shown wherever the word appears, unless the lesson says that another one applies. */
  definition: string;
  /** The lesson that gave the first meaning. Null once a person has changed it. */
  definitionFrom: string | null;
  /** Belongs to the first meaning. */
  details: MeaningDetails;
  otherMeanings: GlossaryMeaning[];
  /** Where the word comes from. */
  origin: string | null;
  /** When an Administrator last said that the word is right. */
  reviewedAt: string | null;
  aliases: string[];
  active: boolean;
  isDefault: boolean;
  /** Original default wording, kept so it can be restored. */
  defaultTerm: string | null;
  defaultDefinition: string | null;
  defaultAliases: string[] | null;
  updatedBy: string | null;
  updatedAt: string | null;
};

/** The built-in words come from the Biology course. */
export const DEFAULT_SUBJECT = "biology";

export type DefaultTerm = { id: string; term: string; definition: string; aliases: string[] };

export function entryFromDefault(term: DefaultTerm): GlossaryEntry {
  return {
    id: term.id,
    subject: DEFAULT_SUBJECT,
    term: term.term,
    definition: term.definition,
    definitionFrom: null,
    details: {},
    otherMeanings: [],
    origin: null,
    reviewedAt: null,
    aliases: term.aliases,
    active: true,
    isDefault: true,
    defaultTerm: term.term,
    defaultDefinition: term.definition,
    defaultAliases: term.aliases,
    updatedBy: null,
    updatedAt: null,
  };
}

/**
 * Seeding plan. Missing defaults are inserted; for existing rows only the
 * stored default_* columns are refreshed, never the live term/definition,
 * so a reviewer's edits are never reset.
 */
export function planDefaultSeed(existing: GlossaryEntry[], defaults: DefaultTerm[]) {
  const byId = new Map(existing.map((entry) => [entry.id, entry]));
  const toInsert = defaults.filter((term) => !byId.has(term.id)).map(entryFromDefault);
  const defaultUpdates = defaults
    .filter((term) => {
      const row = byId.get(term.id);
      return row && (row.defaultTerm !== term.term || row.defaultDefinition !== term.definition || JSON.stringify(row.defaultAliases ?? []) !== JSON.stringify(term.aliases));
    })
    .map((term) => ({ id: term.id, defaultTerm: term.term, defaultDefinition: term.definition, defaultAliases: term.aliases }));
  return { toInsert, defaultUpdates };
}

/** Two spellings of the same word: capitals and spaces do not count. */
export const normalizeWord = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");

/** Whether two meanings say the same thing. Capitals, spaces and a final full stop do not count. */
export const sameText = (left: string, right: string) => normalizeWord(left).replace(/\.$/, "") === normalizeWord(right).replace(/\.$/, "");

/** Only the fields that are filled in. */
export function detailsOf({ examples, note, image }: MeaningDetails): MeaningDetails {
  return { ...(examples?.length ? { examples } : {}), ...(note ? { note } : {}), ...(image ? { image } : {}) };
}

/** Adds the meanings that are new, and never the first one again. */
export function addMeanings(known: GlossaryMeaning[], more: GlossaryMeaning[], first: string, from?: string): GlossaryMeaning[] {
  const all = known.filter((meaning) => !sameText(meaning.definition, first));
  for (const meaning of more) {
    const definition = meaning.definition.trim();
    if (definition && !sameText(definition, first) && !all.some((other) => sameText(other.definition, definition))) all.push({ definition, ...detailsOf(meaning), ...(from ? { from } : {}) });
  }
  return all;
}

/** Every meaning of a word, the first one first. */
export const meaningsOf = (entry: Pick<GlossaryEntry, "definition" | "details" | "otherMeanings">): GlossaryMeaning[] => [{ definition: entry.definition, ...detailsOf(entry.details) }, ...entry.otherMeanings];

/** The lists of words that need attention, on the page that edits the glossary. */
export const ATTENTION = {
  review: "Not reviewed yet",
  example: "No example sentence",
  picture: "No picture",
  lesson: "In no lesson",
} as const;
export type Attention = keyof typeof ATTENTION;

/** taught: the words that lessons teach, by subject. Null when that is not known. */
export function needsAttention(entry: GlossaryEntry, taught: Record<string, string[]> | null): Attention[] {
  const meanings = meaningsOf(entry);
  const words = taught && Object.hasOwn(taught, entry.subject) ? taught[entry.subject] : [];
  return [
    ...(entry.reviewedAt ? [] : ["review" as const]),
    ...(meanings.some((meaning) => meaning.examples?.length) ? [] : ["example" as const]),
    ...(meanings.some((meaning) => meaning.image) ? [] : ["picture" as const]),
    ...(!taught || [entry.term, ...entry.aliases].some((form) => words.includes(normalizeWord(form))) ? [] : ["lesson" as const]),
  ];
}

/** Where a word stands on the glossary page. */
export const wordAnchor = (term: string) => `word-${normalizeWord(term).replace(/[^\p{L}\p{N}]+/gu, "-")}`;

export function cleanAliases(raw: string[] | string): string[] {
  const list = Array.isArray(raw) ? raw : raw.split(/[,\n]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const alias of list.map((value) => value.trim().replace(/\s+/g, " ")).filter(Boolean)) {
    if (!seen.has(normalizeWord(alias))) {
      seen.add(normalizeWord(alias));
      out.push(alias);
    }
  }
  return out;
}

export type EntryDraft = { id?: string; term: string; definition: string; aliases: string[]; otherMeanings?: string[] };

const MOST_MEANINGS = 30;

/** Validation for add/edit. `others` are all other entries of the same subject (active or not). */
export function validateEntry(draft: EntryDraft, others: GlossaryEntry[]): string[] {
  const errors: string[] = [];
  const term = draft.term.trim();
  if (!term) errors.push("Enter a word or phrase.");
  if (!draft.definition.trim()) errors.push("Enter a definition.");
  if (term.length > 80) errors.push("Keep the word or phrase under 80 characters.");
  if (draft.definition.length > 1000) errors.push("Keep the definition under 1000 characters.");
  if ((draft.otherMeanings ?? []).some((meaning) => meaning.length > 1000)) errors.push("Keep every meaning under 1000 characters.");
  if ((draft.otherMeanings ?? []).length > MOST_MEANINGS) errors.push(`Keep a word to ${MOST_MEANINGS} other meanings.`);
  const ownForms = [term, ...draft.aliases].map(normalizeWord).filter(Boolean);
  if (new Set(ownForms).size !== ownForms.length) errors.push("An alternative form repeats the word itself.");
  for (const other of others) {
    if (other.id === draft.id) continue;
    if (normalizeWord(other.term) === normalizeWord(term)) errors.push(`“${other.term}” is already in the glossary.`);
    const theirForms = new Set([other.term, ...other.aliases].map(normalizeWord));
    for (const form of draft.aliases) {
      if (theirForms.has(normalizeWord(form))) errors.push(`The alternative form “${form}” already belongs to “${other.term}”.`);
    }
    if (other.aliases.some((alias) => normalizeWord(alias) === normalizeWord(term))) errors.push(`“${term}” is already an alternative form of “${other.term}”.`);
  }
  return [...new Set(errors)];
}

export type TextSegment = { text: string; entry?: GlossaryEntry };

export type Matcher = { pattern: RegExp; byForm: Map<string, GlossaryEntry> } | null;

/** Builds a matcher over active entries: whole words, any capitalization, longest phrase first. */
export function buildMatcher(entries: GlossaryEntry[]): Matcher {
  const byForm = new Map<string, GlossaryEntry>();
  for (const entry of entries) {
    if (!entry.active) continue;
    for (const form of [entry.term, ...entry.aliases]) {
      const key = normalizeWord(form);
      if (key && !byForm.has(key)) byForm.set(key, entry);
    }
  }
  if (byForm.size === 0) return null;
  const forms = [...byForm.keys()].sort((a, b) => b.length - a.length);
  const escaped = forms.map((form) => form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
  // Unicode-aware whole-word boundaries, so "cell" never matches inside "cellular".
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_-])(${escaped.join("|")})(?![\\p{L}\\p{N}_])`, "giu");
  return { pattern, byForm };
}

/** Splits text into plain and glossary segments. Every occurrence is matched; text is never altered. */
export function segmentText(text: string, matcher: Matcher): TextSegment[] {
  if (!matcher || !text) return [{ text }];
  const segments: TextSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(matcher.pattern)) {
    const entry = matcher.byForm.get(normalizeWord(match[0]));
    if (!entry || match.index === undefined) continue;
    if (match.index > last) segments.push({ text: text.slice(last, match.index) });
    segments.push({ text: match[0], entry });
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments.length ? segments : [{ text }];
}

export function filterEntries<T extends GlossaryEntry>(entries: T[], query: string): T[] {
  const q = normalizeWord(query);
  if (!q) return entries;
  return entries.filter((entry) => [entry.term, entry.definition, ...entry.aliases, ...entry.otherMeanings.map((meaning) => meaning.definition)].some((value) => normalizeWord(value).includes(q)));
}
