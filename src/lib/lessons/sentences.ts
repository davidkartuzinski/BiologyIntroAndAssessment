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

const wordsOf = (sentence: string) => sentence.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Why a sentence can't join the list, or "".
 * Whether it uses the word is not checked, because "nuclei" for "nucleus" would then be refused.
 */
export function sentenceProblem(sentences: string[], text: string): string {
  const words = wordsOf(text);
  if (words.length < 3) return "Write at least three words.";
  return sentences.some((sentence) => wordsOf(sentence).join(" ") === words.join(" ")) ? "You already have this sentence. Write a different one." : "";
}

/** How many sentences are still to write. */
export const sentencesLeft = (sentences: string[]): number => Math.max(0, MIN_SENTENCES - sentences.length);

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

const sentencesOf = (now: Sentences, meaningId: string) => (Object.hasOwn(now.written, meaningId) ? now.written[meaningId] : []);

export function addSentence(now: Sentences, meaningId: string, text: string): Sentences {
  const list = sentencesOf(now, meaningId);
  return sentenceProblem(list, text) ? now : { written: { ...now.written, [meaningId]: [...list, text.trim().replace(/\s+/g, " ")] } };
}

export const removeSentence = (now: Sentences, meaningId: string, index: number): Sentences => ({ written: { ...now.written, [meaningId]: sentencesOf(now, meaningId).filter((_, at) => at !== index) } });
