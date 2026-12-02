/**
 * A chapter on the learner's Placement Test page. Opening it changes nothing:
 * new results stay marked "New" until she presses "Mark as read".
 */
export function ChapterDetails({ open, summary, children }: { open: boolean; summary: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="rounded-2xl border border-border bg-card p-5 shadow-2xs" open={open}>
      {summary}
      {children}
    </details>
  );
}
