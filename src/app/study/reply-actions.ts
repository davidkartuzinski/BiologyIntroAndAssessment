"use server";

import { refresh } from "next/cache";
import { StoreError } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import { findQuestion } from "@/lib/content/questions";
import { validateReply } from "@/lib/replies/logic";
import { markThreadRead, sendReply } from "@/lib/replies/store";

export type ReplyActionResult = { ok: boolean; message: string; sent?: number } | null;

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Sends a reply in a learner's thread for one question. The sender is the
 * signed-in person; a learner always writes in her own thread. Replies never
 * create attempts or change reviews, status, the queue or progress.
 */
export async function sendReplyAction(previous: ReplyActionResult, formData: FormData): Promise<ReplyActionResult> {
  try {
    const viewer = await getViewer();
    if (viewer.role !== "learner" && viewer.role !== "reviewer") return { ok: false, message: "This account cannot send messages." };
    const learnerId = viewer.role === "learner" ? viewer.userId : String(formData.get("learnerId") ?? "");
    const found = findQuestion(String(formData.get("questionId") ?? ""));
    if (!found) return { ok: false, message: "Unknown question." };
    const rawAttempt = String(formData.get("attemptId") ?? "");
    const attemptId = UUID.test(rawAttempt) ? rawAttempt : null;
    const checked = validateReply(formData.get("body"));
    if (!checked.ok) return { ok: false, message: checked.message };
    await sendReply(viewer, { learnerId, questionId: found.question.id, attemptId, body: checked.body });
    refresh();
    return { ok: true, message: "Reply sent.", sent: (previous?.sent ?? 0) + 1 };
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, message: `${error.message} Your reply is still in the box.` };
    console.error("[reply-action] unexpected error", error);
    return { ok: false, message: "Something went wrong. Your reply is still in the box; please try again." };
  }
}

/** Clears the "new reply" indicator for this viewer once the thread is opened. */
export async function markRepliesReadAction(learnerId: string, questionId: string, upTo: string): Promise<void> {
  try {
    const viewer = await getViewer();
    const found = findQuestion(String(questionId));
    if (!found) return;
    await markThreadRead(viewer, String(learnerId), found.question.id, String(upTo));
    refresh(); // updates the indicators on the page and dashboards
  } catch (error) {
    console.error("[reply-action] could not record read replies", error instanceof StoreError ? error.message : error);
  }
}
