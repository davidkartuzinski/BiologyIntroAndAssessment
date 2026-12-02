/**
 * A chapter on the learner's Placement Test page. Opening it changes nothing:
 * new results stay marked "New" until she presses "Mark as read".
 */
export function ChapterDetails({ open, summary, children }: { open: boolean; summary: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="rounded-xl border p-4" open={open}>
      {summary}
      {children}
    </details>
  );
}
