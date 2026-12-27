/** Pure rules behind the interactive patterns, kept apart so they can be tested. */

/** Same order on server and browser, and never already in the correct order. */
export function shuffled<T extends { id: string }>(items: T[]): T[] {
  const hash = (value: string) => {
    let h = 2166136261;
    for (const char of value) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  const out = [...items].sort((a, b) => hash(a.id) - hash(b.id) || a.id.localeCompare(b.id));
  return out.length > 1 && out.every((item, index) => item.id === items[index].id) ? [...out.slice(1), out[0]] : out;
}

export function move<T>(items: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (target < 0 || target >= items.length) return items;
  const out = [...items];
  [out[index], out[target]] = [out[target], out[index]];
  return out;
}

/** Typed copies match when the words and punctuation do; spacing, case and quote style are forgiven. */
export function sameLine(typed: string, expected: string) {
  const clean = (value: string) => value.normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim().replace(/\s+/g, " ").toLowerCase();
  return clean(typed) === clean(expected);
}

export function checkSequence(correct: string[], extra: string[], kept: string[], removed: string[]) {
  const extras = new Set(extra);
  return {
    orderRight: kept.filter((id) => !extras.has(id)).every((id, index) => id === correct.filter((step) => !removed.includes(step))[index]),
    extrasLeftIn: kept.filter((id) => extras.has(id)),
    wronglyRemoved: removed.filter((id) => !extras.has(id)),
  };
}
