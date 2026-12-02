"use server";

import { refresh } from "next/cache";
import { StoreError } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import { findQuestion } from "@/lib/content/questions";
import { findPlacementQuestion, learnerMaySeeQuestion } from "@/lib/placement/store";
import type { Viewer } from "@/lib/auth/viewer";
import { validateReply } from "@/lib/replies/logic";
import { markThreadRead, sendReply } from "@/lib/replies/store";

export type ReplyActionResult = { ok: boolean; message: string; sent?: number } | null;

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * A known question id: an introductory question, or a Placement Test question
 * (messages are allowed on both). A learner may only use placement questions
 * in chapters that are visible to her.
 */
async function knownQuestionId(raw: unknown, viewer: Viewer) {
  const id = String(raw ?? "");
  if (findQuestion(id)) return id;
  const placement = await findPlacementQuestion(id).catch(() => null);
  if (!placement) return null;
  if (viewer.role === "learner" && !(await learnerMaySeeQuestion(viewer, placement).catch(() => false))) return null;
  return placement.id;
}

/**
 * Sends a reply in a learner's thread for one question. The sender is the
 * signed-in person; a learner always writes in her own thread. Replies never
 * create attempts or change reviews, status, the queue or progress.
 */
/** Logs why a message was refused (never its text), so a failed send can be diagnosed. */
function refused(reason: string, detail: Record<string, unknown> = {}): ReplyActionResult {
  console.warn("[reply-action] message refused:", reason, detail);
  return { ok: false, message: reason };
}

export async function sendReplyAction(previous: ReplyActionResult, formData: FormData): Promise<ReplyActionResult> {
  try {
    const viewer = await getViewer();
    if (viewer.role !== "learner" && viewer.role !== "reviewer") return refused("This account cannot send messages.", { role: viewer.role });
    const learnerId = viewer.role === "learner" ? viewer.userId : String(formData.get("learnerId") ?? "");
    const questionId = await knownQuestionId(formData.get("questionId"), viewer);
    if (!questionId) return refused("Unknown question.", { questionId: String(formData.get("questionId") ?? "") });
    const rawAttempt = String(formData.get("attemptId") ?? "");
    const attemptId = UUID.test(rawAttempt) ? rawAttempt : null;
    const checked = validateReply(formData.get("body"));
    if (!checked.ok) return refused(checked.message, { questionId });
    await sendReply(viewer, { learnerId, questionId, attemptId, body: checked.body });
    refresh();
    return { ok: true, message: "Reply sent.", sent: (previous?.sent ?? 0) + 1 };
  } catch (error) {
    if (error instanceof StoreError) {
      console.warn("[reply-action] message not stored:", error.message);
      return { ok: false, message: `${error.message} Your reply is still in the box.` };
    }
    console.error("[reply-action] unexpected error", error);
    return { ok: false, message: "Something went wrong. Your reply is still in the box; please try again." };
  }
}

/** Clears the "new reply" indicator for this viewer once the thread is opened. */
export async function markRepliesReadAction(learnerId: string, questionId: string, upTo: string): Promise<void> {
  try {
    const viewer = await getViewer();
    const known = await knownQuestionId(questionId, viewer);
    // Placement Test threads are cleared only by "Mark as read", never by opening them.
    if (!known || known.startsWith("pt-")) return;
    await markThreadRead(viewer, String(learnerId), known, String(upTo));
    refresh(); // updates the indicators on the page and dashboards
  } catch (error) {
    console.error("[reply-action] could not record read replies", error instanceof StoreError ? error.message : error);
  }
}
