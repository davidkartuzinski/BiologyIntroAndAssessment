/**
 * Display-only word comparison between two submitted answers.
 * Never used to change stored text.
 */
export type DiffSegment = { type: "same" | "added" | "removed"; text: string };

type Word = { word: string; space: string };

/**
 * Splits text into words, each carrying the whitespace that follows it, so
 * spaces and line breaks travel with their word and are never matched on
 * their own (a bare " " matching between unrelated words is what used to
 * strip the spaces out of added wording).
 */
function tokenize(text: string): { lead: string; words: Word[] } {
  const lead = /^\s*/.exec(text)?.[0] ?? "";
  const words = [...text.slice(lead.length).matchAll(/(\S+)(\s*)/g)].map((match) => ({ word: match[1], space: match[2] }));
  return { lead, words };
}

export function wordDiff(previous: string, current: string): DiffSegment[] {
  const before = tokenize(previous);
  const after = tokenize(current);
  const a = before.words;
  const b = after.words;
  // Longest common subsequence table over words (answers are capped at 5000 characters).
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lcs[i][j] = a[i].word === b[j].word ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  // Unchanged words show the current answer's spacing; if the current word ends
  // the answer, keep the earlier spacing so a following deletion stays separated.
  const lead = after.lead || before.lead;
  const tidy: DiffSegment[] = lead ? [{ type: "same", text: lead }] : [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i].word === b[j].word) {
      tidy.push({ type: "same", text: b[j].word + (b[j].space || a[i].space) });
      i += 1;
      j += 1;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      tidy.push({ type: "removed", text: a[i].word + a[i].space });
      i += 1;
    } else {
      tidy.push({ type: "added", text: b[j].word + b[j].space });
      j += 1;
    }
  }
  for (; i < a.length; i += 1) tidy.push({ type: "removed", text: a[i].word + a[i].space });
  for (; j < b.length; j += 1) tidy.push({ type: "added", text: b[j].word + b[j].space });

  // Group all removals before additions inside each changed run, then merge neighbours.
  const ordered: DiffSegment[] = [];
  let run: DiffSegment[] = [];
  const flush = () => {
    ordered.push(...run.filter((s) => s.type === "removed"), ...run.filter((s) => s.type === "added"));
    run = [];
  };
  for (const segment of tidy) {
    if (segment.type === "same") {
      flush();
      ordered.push(segment);
    } else run.push(segment);
  }
  flush();

  const merged: DiffSegment[] = [];
  for (const segment of ordered) {
    const last = merged[merged.length - 1];
    if (last && last.type === segment.type) last.text += segment.text;
    else merged.push({ ...segment });
  }
  // Keep the space between a deletion and its replacement visible.
  return merged.map((segment, index) =>
    segment.type === "removed" && merged[index + 1]?.type === "added" && !/\s$/.test(segment.text) ? { ...segment, text: `${segment.text} ` } : segment,
  );
}

export function hasChanges(segments: DiffSegment[]) {
  return segments.some((segment) => segment.type !== "same");
}
