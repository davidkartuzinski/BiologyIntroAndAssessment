/**
 * Bold, italics and links in lesson text, written as a small part of Markdown:
 * *italic*, **bold** and [words](https://address). A backslash before a sign
 * shows the sign itself. It only applies to a lesson with "textFormat":
 * "markdown". In any other lesson the text is shown exactly as typed.
 *
 * Pure, so the lesson page, the editor and the format check share it.
 */
export type Run = { text: string; bold?: boolean; italic?: boolean; href?: string };

const SIGNS = /[\\*[\]]/g;
const LINK = /\[((?:\\.|[^\\[\]])+)\]\(([^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/y;
const isSpace = (character: string | undefined) => character === undefined || /\s/.test(character);

/** A safe address for a link, or null. Only https is followed, as everywhere in a lesson. */
export function linkAddress(address: string): string | null {
  return /^https:\/\/[^\s"<>\\]+$/.test(address) && URL.canParse(address) ? address : null;
}

/** Text that means itself: every sign is shown, not followed. */
export const escapeText = (text: string) => text.replace(SIGNS, "\\$&");

type Token = { text: string; href?: string; bold?: boolean; italic?: boolean } | { marker: "bold" | "italic"; opens: boolean; closes: boolean; used: boolean };

function tokenize(source: string, badLinks: string[]): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character === "\\" && /[!-/:-@[-`{-~]/.test(source[index + 1] ?? "")) {
      tokens.push({ text: source[index + 1] });
      index += 2;
      continue;
    }
    if (character === "[") {
      LINK.lastIndex = index;
      const match = LINK.exec(source);
      const href = match ? linkAddress(match[2]) : null;
      if (match && href) {
        tokens.push(...parseRuns(match[1], badLinks).map((run) => ({ ...run, href })));
        index += match[0].length;
        continue;
      }
      if (match) badLinks.push(match[0]);
    }
    if (character === "*") {
      let end = index;
      while (source[end] === "*") end += 1;
      const count = end - index;
      const edges = { opens: !isSpace(source[end]), closes: !isSpace(source[index - 1]), used: false };
      if (count > 3) tokens.push({ text: source.slice(index, end) });
      if (count === 2 || count === 3) tokens.push({ marker: "bold", ...edges });
      if (count === 1 || count === 3) tokens.push({ marker: "italic", ...edges });
      index = end;
      continue;
    }
    tokens.push({ text: character });
    index += 1;
  }
  return tokens;
}

/** Joins neighbours that look the same. */
function join(runs: Run[]): Run[] {
  const joined: Run[] = [];
  for (const { text, bold, italic, href } of runs) {
    const last = joined.at(-1);
    if (last && !last.bold === !bold && !last.italic === !italic && last.href === href) last.text += text;
    else joined.push({ text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}), ...(href ? { href } : {}) });
  }
  return joined;
}

function parseRuns(source: string, badLinks: string[]): Run[] {
  const tokens = tokenize(source, badLinks);
  // A sign counts only when it has a partner. A lone star, as in 3 * 4, is a star.
  const open: Partial<Record<"bold" | "italic", Extract<Token, { marker: string }>>> = {};
  for (const token of tokens) {
    if (!("marker" in token)) continue;
    const partner = open[token.marker];
    if (partner && token.closes) {
      partner.used = token.used = true;
      open[token.marker] = undefined;
    } else if (!partner && token.opens) open[token.marker] = token;
  }
  const on = { bold: false, italic: false };
  const runs: Run[] = [];
  for (const token of tokens) {
    if (!("marker" in token)) runs.push({ ...token, bold: token.bold || on.bold, italic: token.italic || on.italic });
    else if (token.used) on[token.marker] = !on[token.marker];
    else runs.push({ text: token.marker === "bold" ? "**" : "*", ...on });
  }
  return join(runs);
}

export const parseRichText = (source: string): Run[] => parseRuns(source, []);

/** Links that would not work, such as one starting with http. */
export function brokenLinks(source: string): string[] {
  const found: string[] = [];
  parseRuns(source, found);
  return found;
}

export const plainText = (source: string) => parseRichText(source).map((run) => run.text).join("");

type Piece = { text: string; bold: boolean; italic: boolean; space: boolean };

function writePieces(pieces: Piece[]): string {
  // A sign must touch its words, so a space at either end of bold or italics is left outside.
  for (const style of ["bold", "italic"] as const) {
    for (let start = 0; start < pieces.length; start += 1) {
      if (!pieces[start][style]) continue;
      let end = start;
      while (pieces[end + 1]?.[style]) end += 1;
      for (let at = start; at <= end && pieces[at].space; at += 1) pieces[at][style] = false;
      for (let at = end; at >= start && pieces[at].space; at -= 1) pieces[at][style] = false;
      start = end;
    }
  }
  let written = "";
  const on = { bold: false, italic: false };
  for (const piece of [...pieces, { text: "", bold: false, italic: false }]) {
    if (piece.bold !== on.bold) written += "**";
    if (piece.italic !== on.italic) written += "*";
    on.bold = piece.bold;
    on.italic = piece.italic;
    written += piece.text;
  }
  return written;
}

const lettersOf = (run: Run): Piece[] => [...run.text].map((letter) => ({ text: escapeText(letter), bold: Boolean(run.bold), italic: Boolean(run.italic), space: isSpace(letter) }));

export function writeRichText(runs: Run[]): string {
  const pieces: Piece[] = [];
  for (let index = 0; index < runs.length; index += 1) {
    const { href } = runs[index];
    if (!href) {
      pieces.push(...lettersOf(runs[index]));
      continue;
    }
    const label = [runs[index]];
    while (runs[index + 1]?.href === href) label.push(runs[(index += 1)]);
    // What the whole link shares goes around it, and the rest inside.
    const bold = label.every((run) => run.bold);
    const italic = label.every((run) => run.italic);
    const words = writePieces(label.flatMap((run) => lettersOf({ ...run, bold: run.bold && !bold, italic: run.italic && !italic })));
    if (words.trim()) pieces.push({ text: `[${words}](${href.replace(/\(/g, "%28").replace(/\)/g, "%29")})`, bold, italic, space: false });
  }
  return writePieces(pieces);
}

type TextBlock = { type: string; [field: string]: unknown };

/** The fields of a block that can hold bold, italics and links. Titles, words, questions and Teaching Patterns are plain. */
const FORMATTED: Record<string, string[]> = { heading: ["text"], paragraph: ["text"], quote: ["text"], note: ["text"], list: ["intro", "items"], table: ["caption", "headers", "rows"], image: ["caption"] };

/** Changes every formatted text in a section and leaves the rest alone. "path" is the place, as the format check writes it. */
export function mapFormatted<S extends { overview: string[]; blocks: TextBlock[] }>(section: S, change: (text: string, path: string) => string): S {
  const walk = (value: unknown, path: string): unknown =>
    typeof value === "string" ? change(value, path) : Array.isArray(value) ? value.map((item, index) => walk(item, `${path}[${index}]`)) : value;
  return {
    ...section,
    overview: walk(section.overview, "overview") as string[],
    blocks: section.blocks.map((block, index) => {
      const fields = (FORMATTED[block.type] ?? []).filter((field) => block[field] !== undefined);
      return { ...block, ...Object.fromEntries(fields.map((field) => [field, walk(block[field], `blocks[${index}].${field}`)])) };
    }),
  };
}
