/** True when nothing has changed since the answer was sent. Boxes left empty count as missing. */
export function sameEntry(a: Record<string, string>, b: Record<string, string>) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => (a[key] ?? "") === (b[key] ?? ""));
}
