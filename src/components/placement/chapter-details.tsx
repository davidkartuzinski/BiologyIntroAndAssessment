"use client";

import { useRef } from "react";
import { markFeedbackSeenAction } from "@/app/study/actions";

/**
 * A chapter on the learner's Placement Test page. Opening it records that she
 * has seen its newly visible results (the same "feedback seen" record as other
 * reviews), which clears the red dot on the Placement Test menu item.
 */
export function ChapterDetails({ open, unseenReviewIds, summary, children }: { open: boolean; unseenReviewIds: string[]; summary: React.ReactNode; children: React.ReactNode }) {
  const marked = useRef<string>("");
  const markSeen = (isOpen: boolean) => {
    const key = unseenReviewIds.join(",");
    if (!isOpen || !key || marked.current === key) return;
    marked.current = key;
    void markFeedbackSeenAction(unseenReviewIds);
  };
  return (
    <details
      className="rounded-xl border p-4"
      open={open}
      ref={(element) => {
        if (element?.open) markSeen(true); // already open on arrival (new results open the chapter)
      }}
      onToggle={(event) => markSeen(event.currentTarget.open)}
    >
      {summary}
      {children}
    </details>
  );
}
