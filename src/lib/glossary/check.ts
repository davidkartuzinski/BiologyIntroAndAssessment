/** Checks what an Administrator typed about a word. Server and tests only, because it brings the whole lesson format along. */
import { z } from "zod";
import { imageSchema } from "../../content/teaching-patterns/schema.ts";
import { cleanAliases, detailsOf, sameText, type GlossaryMeaning } from "./logic.ts";

const LONGEST = 1000;
const line = z.string().trim().max(300);
const meaningSchema = z.object({
  definition: z.string().trim().max(LONGEST),
  examples: z.array(line).max(5).optional().transform((items) => items?.filter(Boolean)),
  note: z.string().trim().max(2000).optional(),
  image: imageSchema.optional(),
});
export const wordInputSchema = z.object({
  id: z.string().max(200).optional(),
  subject: z.string().max(80),
  term: z.string().transform((term) => term.trim().replace(/\s+/g, " ")),
  aliases: z.string().max(2000).transform((aliases) => cleanAliases(aliases)),
  origin: line,
  active: z.boolean(),
  meanings: z.array(z.unknown()).min(1).max(40),
});
export type WordInput = { id?: string; subject: string; term: string; aliases: string; origin: string; active: boolean; meanings: unknown[] };
export type CheckedWord = Omit<z.output<typeof wordInputSchema>, "meanings"> & { meanings: GlossaryMeaning[] };

function problemWith(issue: z.core.$ZodIssue, at: string): string {
  switch (issue.path[0]) {
    case "definition":
      return `${at}: keep the definition under ${LONGEST} characters.`;
    case "examples":
      return `${at}: give up to five example sentences of up to 300 characters each.`;
    case "note":
      return `${at}: keep the note under 2000 characters.`;
    default:
      return `${at}: the picture needs a link that starts with https, one sentence on what it shows, a title, the page it comes from and a licence. Fill these in, or remove the picture.`;
  }
}

/** A meaning with nothing in it is left out, and one that says the same as an earlier one too. The first one is always there. */
export function checkWord(raw: unknown): { ok: true; word: CheckedWord } | { ok: false; message: string } {
  const read = wordInputSchema.safeParse(raw);
  if (!read.success) return { ok: false, message: read.error.issues[0].path[0] === "origin" ? "Keep where the word comes from under 300 characters." : "This word could not be read. Reload the page and try again." };
  const problems: string[] = [];
  const meanings: GlossaryMeaning[] = [];
  read.data.meanings.forEach((item, index) => {
    const at = index === 0 ? "First meaning" : `Meaning ${index + 1}`;
    const meaning = meaningSchema.safeParse(item);
    if (!meaning.success) {
      problems.push(...new Set(meaning.error.issues.map((issue) => problemWith(issue, at))));
      return;
    }
    const { definition } = meaning.data;
    const details = detailsOf(meaning.data);
    if (!definition && index > 0) {
      if (Object.keys(details).length > 0) problems.push(`${at}: enter a definition, or remove this meaning.`);
      return;
    }
    if (meanings.some((other) => sameText(other.definition, definition))) problems.push(`${at} says the same as an earlier one. Remove one of them.`);
    else meanings.push({ definition, ...details });
  });
  return problems.length > 0 ? { ok: false, message: problems.join(" ") } : { ok: true, word: { ...read.data, meanings } };
}
