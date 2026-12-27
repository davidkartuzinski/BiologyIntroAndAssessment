/**
 * The words a lesson teaches, and their way into the glossary. Pure, so the
 * editor, the pages and the tests share it.
 *
 * A word is defined in one of two ways: in "Learn the words first", before the
 * section that studies it, or in the lesson's vocabulary, for a word that is
 * only mentioned and needs no more than a tooltip.
 */
import { addMeanings, entryFromDefault, normalizeWord, sameText, validateEntry, type GlossaryEntry } from "../glossary/logic.ts";

export type Word = { term: string; definition: string };
/** A word as "Learn the words first" holds it. */
export type StudiedWord = Word & { id: string; examples?: string[]; otherMeanings?: { id: string; definition: string; examples?: string[] }[]; [field: string]: unknown };
/** A word of a lesson, with every other meaning the lesson gives it. */
export type LessonWord = Word & { others: string[] };

const LEARN = "learn-the-words-first";
type AnyBlock = { type: string; [field: string]: unknown };
type HasWords = { vocabulary: Word[]; sections: { blocks: AnyBlock[] }[] };

const studied = (section: { blocks: AnyBlock[] }) =>
  section.blocks.filter((block) => block.type === "teaching-pattern" && block.pattern === LEARN).flatMap((block) => (block.props as { terms?: StudiedWord[] } | undefined)?.terms ?? []);

/**
 * Every word of a lesson once, with the meaning that applies.
 * For one section that is the meaning studied there or last studied before it,
 * then the tooltip's, then one studied later. For the lesson as a whole the first one wins.
 */
export function lessonWords(lesson: HasWords, section?: number): LessonWord[] {
  const lists = lesson.sections.map(studied);
  const ordered: (Word | StudiedWord)[] = section === undefined
    ? [...lesson.vocabulary, ...lists.flat()]
    : [...lists.slice(0, section + 1).reverse().flat(), ...lesson.vocabulary, ...lists.slice(section + 1).flat()];
  const found = new Map<string, LessonWord>();
  for (const word of ordered) {
    const others = "otherMeanings" in word && Array.isArray(word.otherMeanings) ? word.otherMeanings.map((meaning) => meaning.definition) : [];
    const key = normalizeWord(word.term);
    const known = found.get(key);
    if (known) known.others.push(word.definition, ...others);
    else found.set(key, { term: word.term.trim(), definition: word.definition.trim(), others });
  }
  return [...found.values()].map((word) => ({ ...word, others: addMeanings([], word.others, word.definition).map((meaning) => meaning.definition) }));
}

/** "membrane" also appears as "membranes". Only the plain "s", because a wrong form would mark a wrong word. */
const pluralOf = (term: string) => (/[a-z]$/.test(term) && !/(?:[sxzy]|ch|sh)$/.test(term) ? [`${term}s`] : []);

export type NewWord = LessonWord & { aliases: string[] };
export type ChangedWord = Pick<GlossaryEntry, "id" | "term" | "definition" | "otherMeanings">;

const entryFor = (term: string, entries: GlossaryEntry[]) => entries.find((entry) => [entry.term, ...entry.aliases].some((known) => normalizeWord(known) === normalizeWord(term)));

/**
 * What publishing a lesson changes in the glossary of its subject. A new word is added.
 * A word that is there gets the lesson's meanings beside its own, and the ones this
 * lesson gave it earlier are replaced. A word that was switched off is left alone.
 */
export function planWords(words: LessonWord[], entries: GlossaryEntry[], lessonId: string) {
  const add: NewWord[] = [];
  const change: ChangedWord[] = [];
  const refused: string[] = [];
  const all = [...entries];
  for (const word of words) {
    const known = entryFor(word.term, all);
    if (known) {
      if (!known.active) continue;
      const ours = known.definitionFrom === lessonId;
      const definition = ours ? word.definition : known.definition;
      const kept = known.otherMeanings.filter((meaning) => meaning.from !== lessonId);
      const otherMeanings = addMeanings(kept, ours ? word.others : [word.definition, ...word.others], definition, lessonId);
      if (definition === known.definition && JSON.stringify(otherMeanings) === JSON.stringify(known.otherMeanings)) continue;
      if (validateEntry({ ...known, definition, otherMeanings: otherMeanings.map((meaning) => meaning.definition) }, []).length > 0) refused.push(word.term);
      else change.push({ id: known.id, term: known.term, definition, otherMeanings });
      continue;
    }
    const whole = { ...word, aliases: pluralOf(word.term) };
    const fits = [whole, { ...whole, aliases: [] }].find((draft) => validateEntry({ ...draft, otherMeanings: draft.others }, all).length === 0);
    if (!fits) {
      refused.push(word.term);
      continue;
    }
    add.push(fits);
    all.push(entryFromDefault({ id: `lesson-${add.length}`, ...fits }));
  }
  return { add, change, refused };
}

/** The glossary as one section of a lesson shows it: the lesson's own words first with the meaning that applies there. */
export function withLessonWords(entries: GlossaryEntry[], lesson: HasWords, section?: number): GlossaryEntry[] {
  const words = lessonWords(lesson, section);
  const own = new Map(words.flatMap((word) => {
    const entry = entryFor(word.term, entries);
    return entry ? [[entry.id, word] as const] : [];
  }));
  const shown = entries.map((entry) => {
    const word = own.get(entry.id);
    return word ? { ...entry, definition: word.definition, otherMeanings: addMeanings([], [...word.others, entry.definition, ...entry.otherMeanings.map((meaning) => meaning.definition)], word.definition) } : entry;
  });
  const added = planWords(words, entries, "").add.map((word, index) => ({ ...entryFromDefault({ id: `this-lesson-${index}`, ...word }), otherMeanings: addMeanings([], word.others, word.definition) }));
  return [...shown, ...added];
}

const sameWord = (left: unknown, right: string) => typeof left === "string" && normalizeWord(left) === normalizeWord(right);

/** Puts a word into a "Learn the words first". One that is there gets the new meanings and keeps its picture and note. Null when it is full. */
export function addTerm(block: AnyBlock, word: StudiedWord): AnyBlock | null {
  const props = (block.props ?? {}) as Record<string, unknown>;
  const terms = ((Array.isArray(props.terms) ? props.terms : []) as StudiedWord[]).filter((item) => item.term || item.definition);
  const at = terms.findIndex((item) => sameWord(item.term, word.term));
  if (at < 0 && terms.length >= 12) return null;
  const { examples: _examples, otherMeanings: _others, ...kept } = terms[at] ?? {};
  void _examples;
  void _others;
  const next = at < 0 ? [...terms, word] : terms.map((item, index) => (index === at ? { ...kept, ...word, id: item.id } : item));
  return { ...block, props: { ...props, terms: next } };
}

/** Puts a word into the lesson's vocabulary, so that it has a tooltip. One that is there gets the new meaning. */
export function addTooltip<T extends Record<string, unknown>>(vocabulary: T[], word: Word & { id: string }): (T | (Word & { id: string }))[] {
  const at = vocabulary.findIndex((item) => sameWord(item.term, word.term));
  const { id, term, definition } = word;
  return at < 0 ? [...vocabulary, { id, term, definition }] : vocabulary.map((item, index) => (index === at ? { ...item, definition } : item));
}

export type FoundMeaning = { definition: string; examples: string[]; source: string };
/** What the editor knows about a word of the glossary. */
export type KnownWord = { term: string; aliases: string[]; meanings: string[] };

/** The meanings a writer can pick from for a word that the glossary has, also in another form. */
export function knownMeanings(term: string, words: KnownWord[]): string[] {
  return words.find((word) => [word.term, ...word.aliases].some((form) => sameWord(form, term)))?.meanings ?? [];
}

/** Every word a lesson defines, those of the section with this block first. A lesson that is not finished may have empty ones. */
export function wordsNear(lesson: HasWords, blockId: string): Word[] {
  const here = lesson.sections.filter((section) => section.blocks.some((block) => block.id === blockId));
  return [...here, ...lesson.sections.filter((section) => !here.includes(section))].flatMap(studied).concat(lesson.vocabulary as StudiedWord[]).filter((word) => word?.term);
}

/** A word that the lesson already defines: its meaning first, then the other meanings it shows. */
export function lessonMeanings(forms: string[], words: Word[]): { term: string; meanings: Omit<FoundMeaning, "source">[] } | null {
  const word = forms.map((form) => words.find((item) => sameWord(item.term, form) && item.definition)).find(Boolean) as StudiedWord | undefined;
  if (!word) return null;
  return { term: word.term, meanings: [word, ...(word.otherMeanings ?? [])].filter((meaning) => meaning.definition).map(({ definition, examples }) => ({ definition, examples: examples ?? [] })) };
}

/** The word as it goes into the lesson, from the meaning that applies and the others that were ticked. */
export function chosenWord(term: string, applies: { definition: string; examples: string[] }, others: { definition: string; examples: string[] }[], newId: () => string): StudiedWord {
  const examples = (list: string[]) => (list.length > 0 ? { examples: list.slice(0, 5).map((item) => item.slice(0, 300)) } : {});
  const rest = others.filter((meaning) => !sameText(meaning.definition, applies.definition)).slice(0, 8);
  return {
    id: newId(), term: term.trim().replace(/\s+/g, " "), definition: applies.definition.trim(), ...examples(applies.examples),
    ...(rest.length > 0 ? { otherMeanings: rest.map((meaning) => ({ id: newId(), definition: meaning.definition, ...examples(meaning.examples) })) } : {}),
  };
}

type EditorPart = { id: string; type: string; props?: Record<string, unknown>; children?: EditorPart[] };

/** Where a word chosen in the text goes: the section's "Learn the words first", or the place for a new one, right below the overview. */
export function wordsPlace(parts: EditorPart[], fromId: string): { card: string } | { after: string } | { before: string } {
  const holds = (part: EditorPart): boolean => part.id === fromId || Boolean(part.children?.some(holds));
  const at = Math.max(0, parts.findIndex(holds));
  let start = at;
  while (start > 0 && parts[start].type !== "section") start -= 1;
  let end = start + 1;
  while (end < parts.length && parts[end].type !== "section") end += 1;
  const card = parts.slice(start, end).find((part) => part.type === "card" && String(part.props?.data).includes(`"pattern":"${LEARN}"`));
  if (card) return { card: card.id };
  if (parts[start].type !== "section") return { before: parts[start].id };
  let last = start;
  while (parts[last + 1]?.type === "overview") last += 1;
  return { after: parts[last].id };
}
