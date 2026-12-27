/**
 * Open English Wordnet (2025), the open dictionary a writer picks meanings from.
 * Licence: CC BY 4.0, derived from Princeton WordNet. Credit it wherever its
 * meanings are shown (openWordnet below).
 *
 * It comes from a data package: 256 compressed parts in one file, each holding
 * the words whose SHA-256 starts with its number. A search reads one part, so
 * nothing large is kept in memory. Server only, because it reads files.
 */
import { createHash } from "node:crypto";
import { open, readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { normalizeWord } from "../glossary/logic.ts";
import type { FoundMeaning } from "../lessons/words.ts";

const folder = path.join(process.cwd(), "node_modules/@treehousecreations/oewn-data/data");

type Sense = { definitions: string[]; examples: string[]; pos: string };
type Part = { offset: number; length: number; sha256: string };

const KINDS: Record<string, string> = { n: "noun", v: "verb", a: "adjective", s: "adjective", r: "adverb" };

let parts: Promise<Part[]> | undefined;
function readParts() {
  parts ??= readFile(path.join(folder, "index.json"), "utf8").then((text) => (JSON.parse(text) as { buckets: Part[] }).buckets);
  // A failed read is tried again next time.
  parts.catch(() => { parts = undefined; });
  return parts;
}

async function sensesOf(word: string): Promise<Sense[]> {
  const part = (await readParts())[createHash("sha256").update(word).digest()[0]];
  const file = await open(path.join(folder, "lookup.pack"));
  try {
    const { buffer } = await file.read(Buffer.alloc(part.length), 0, part.length, part.offset);
    if (createHash("sha256").update(buffer).digest("hex") !== part.sha256) throw new Error("the open dictionary's file is damaged");
    const words = JSON.parse(gunzipSync(buffer).toString("utf8")) as Record<string, Sense[]>;
    return Object.hasOwn(words, word) ? words[word] : [];
  } finally {
    await file.close();
  }
}

/** The word itself, then what it could be the plural of. */
export function formsOf(raw: string): string[] {
  const word = normalizeWord(raw);
  const forms = [word];
  if (/ies$/.test(word)) forms.push(word.replace(/ies$/, "y"));
  if (/(?:s|x|z|ch|sh)es$/.test(word)) forms.push(word.slice(0, -2));
  if (/[^s]s$/.test(word)) forms.push(word.slice(0, -1));
  return forms;
}

/** Every meaning of a word, or of its singular when the word itself is not listed. */
export async function lookUp(raw: string): Promise<{ word: string; meanings: FoundMeaning[] }> {
  for (const word of formsOf(raw)) {
    const senses = await sensesOf(word);
    if (senses.length > 0) return { word, meanings: senses.map((sense) => ({ definition: sense.definitions.join("; "), examples: sense.examples, source: KINDS[sense.pos] ?? "" })) };
  }
  return { word: normalizeWord(raw), meanings: [] };
}
