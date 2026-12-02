"use client";

import { useEffect } from "react";
import { REVIEW_VIEW_COOKIE } from "@/lib/placement/tracking";

/**
 * Remembers which list, filter and sort David last used on Placement Results,
 * so returning to the page (for example after grading) shows the same list.
 * Holds only the list choice, never any answer or learner data beyond the id in the link.
 */
export function RememberView({ query }: { query: string }) {
  useEffect(() => {
    document.cookie = `${REVIEW_VIEW_COOKIE}=${encodeURIComponent(query)}; path=/study/review; max-age=${60 * 60 * 24 * 90}; samesite=lax`;
  }, [query]);
  return null;
}
