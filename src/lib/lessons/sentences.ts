/**
 * The sentences a student writes to understand a new word. They are for the
 * student alone (owner, 2026-12-27): never sent to the site, never graded, and
 * erased when the student marks the words done. Until then they stay in the
 * student's own browser, so a reload loses nothing.
 */
export type Sentences = { done?: true; written: Record<string, string[]> };

/** Where the browser keeps them. */
export const sentencesKey = (studentId: string, lesson: { subject: string; id: string }, blockId: string) => `sentences:${studentId}:${lesson.subject}/${lesson.id}/${blockId}`;

/** Each word needs this many sentences, with the meaning that applies, before it can be marked done (owner, 2026-12-27). */
export const MIN_SENTENCES = 2;

/**
 * How many sentences are still to write. One counts from three words up, and the same one twice counts once.
 * Whether it uses the word is not checked, because "nuclei" for "nucleus" would then be refused.
 */
export function sentencesLeft(sentences: string[]): number {
  const words = sentences.map((sentence) => sentence.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  return Math.max(0, MIN_SENTENCES - new Set(words.filter((list) => list.length >= 3).map((list) => list.join(" "))).size);
}

export function parseSentences(raw: string): Sentences {
  try {
    const value = JSON.parse(raw) as { done?: unknown; written?: unknown } | null;
    const written = value?.written && typeof value.written === "object" ? Object.entries(value.written) : [];
    return {
      ...(value?.done === true ? { done: true as const } : {}),
      written: Object.fromEntries(written.filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && entry[1].every((sentence) => typeof sentence === "string"))),
    };
  } catch {
    return { written: {} };
  }
}

/** Changes one sentence. The one after the last is new, and empty ones at the end are dropped. */
export function withSentence(now: Sentences, meaningId: string, index: number, text: string): Sentences {
  const list = [...(Object.hasOwn(now.written, meaningId) ? now.written[meaningId] : [])];
  list[index] = text;
  while (list.length > 0 && !list[list.length - 1].trim()) list.pop();
  return { written: { ...now.written, [meaningId]: list } };
}
