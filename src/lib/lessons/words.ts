/**
 * The words a lesson teaches, and their way into the dictionary. Pure, so the
 * editor, the pages and the tests share it.
 */
import { entryFromDefault, normalizeWord, validateEntry, type GlossaryEntry } from "../glossary/logic.ts";

export type Word = { term: string; definition: string };

const LEARN = "learn-the-words-first";
type AnyBlock = { type: string; [field: string]: unknown };
type HasWords = { vocabulary: Word[]; sections: { blocks: AnyBlock[] }[] };

/** Every word with a meaning, from the lesson's own list and from each "Learn the words first". The first meaning wins. */
export function lessonWords(lesson: HasWords): Word[] {
  const patterns = lesson.sections.flatMap((section) => section.blocks).filter((block) => block.type === "teaching-pattern" && block.pattern === LEARN);
  const words = [...lesson.vocabulary, ...patterns.flatMap((block) => (block.props as { terms: Word[] }).terms)];
  const seen = new Set<string>();
  return words.flatMap(({ term, definition }) => {
    const key = normalizeWord(term);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ term: term.trim(), definition: definition.trim() }];
  });
}

/** "membrane" also appears as "membranes". Only the plain "s", because a wrong form would mark a wrong word. */
const pluralOf = (term: string) => (/[a-z]$/.test(term) && !/(?:[sxzy]|ch|sh)$/.test(term) ? [`${term}s`] : []);

export type NewWord = Word & { aliases: string[] };

/** What the dictionary does not have yet. A word it has, also one that was switched off, keeps its meaning there. */
export function planWords(words: Word[], entries: GlossaryEntry[]) {
  const add: NewWord[] = [];
  const refused: string[] = [];
  const all = [...entries];
  for (const word of words) {
    const form = normalizeWord(word.term);
    if (all.some((entry) => [entry.term, ...entry.aliases].some((known) => normalizeWord(known) === form))) continue;
    const whole = { ...word, aliases: pluralOf(word.term) };
    const fits = [whole, { ...whole, aliases: [] }].find((draft) => validateEntry(draft, all).length === 0);
    if (!fits) {
      refused.push(word.term);
      continue;
    }
    add.push(fits);
    all.push(entryFromDefault({ id: `lesson-${add.length}`, ...fits }));
  }
  return { add, refused };
}

/** The dictionary, with this lesson's words too, so they have tooltips before they are added. */
export function withLessonWords(entries: GlossaryEntry[], lesson: HasWords): GlossaryEntry[] {
  return [...entries, ...planWords(lessonWords(lesson), entries).add.map((word, index) => entryFromDefault({ id: `this-lesson-${index}`, ...word }))];
}

const sameWord = (left: unknown, right: string) => typeof left === "string" && normalizeWord(left) === normalizeWord(right);

/** Fills an empty meaning from the dictionary once the word is in it. */
export function fillMeanings(props: Record<string, unknown>, dictionary: Word[]): Record<string, unknown> {
  if (!Array.isArray(props.terms)) return props;
  return { ...props, terms: (props.terms as (Word & { id: string })[]).map((item) => (item.definition ? item : { ...item, definition: dictionary.find((word) => sameWord(item.term, word.term))?.definition ?? "" })) };
}

/** Puts one more word into a "Learn the words first", or returns null when it is full. */
export function addTerm(block: AnyBlock, term: string, id: string): AnyBlock | null {
  const props = (block.props ?? {}) as Record<string, unknown>;
  const terms = (Array.isArray(props.terms) ? props.terms : []) as (Word & { id: string })[];
  if (terms.some((item) => sameWord(item.term, term))) return block;
  const kept = terms.filter((item) => item.term || item.definition);
  return kept.length >= 12 ? null : { ...block, props: { ...props, terms: [...kept, { id, term, definition: "" }] } };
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
