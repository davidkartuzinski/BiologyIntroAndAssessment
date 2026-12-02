"use server";

import { refresh } from "next/cache";
import { StoreError } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import { addReadMarks } from "@/lib/placement/read-marks";
import type { ReadKind } from "@/lib/placement/tracking";

export type ReadMarkResult = { ok: boolean; message: string };

const KINDS: ReadKind[] = ["answer", "result", "reply"];

/**
 * "Mark as read" / "Mark as unread" for Placement Test items. Adds a history
 * row per item (0011); never changes an answer, review, reply or the queue.
 * A learner always marks her own items; a reviewer only his learners' items.
 */
export async function markPlacementItemsAction(input: { learnerId?: string; items: { kind: string; itemId: string }[]; state: "read" | "unread" }): Promise<ReadMarkResult> {
  try {
    const viewer = await getViewer();
    if (viewer.role !== "learner" && viewer.role !== "reviewer") return { ok: false, message: "This account cannot mark items read." };
    const learnerId = viewer.role === "learner" ? viewer.userId : String(input?.learnerId ?? "");
    const state = input?.state === "unread" ? "unread" : "read";
    const items = (Array.isArray(input?.items) ? input.items : [])
      .map((item) => ({ kind: String(item?.kind) as ReadKind, itemId: String(item?.itemId ?? "") }))
      .filter((item) => KINDS.includes(item.kind));
    const count = await addReadMarks(viewer, learnerId, items, state);
    refresh(); // updates the labels, list counts and menu dots
    if (count === 0) return { ok: true, message: "Nothing to mark." };
    return { ok: true, message: state === "read" ? "Marked as read." : "Marked as unread." };
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, message: error.message };
    console.error("[read-marks] unexpected error", error);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}
