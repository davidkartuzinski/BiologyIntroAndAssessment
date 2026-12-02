import "server-only";

import type { Viewer } from "@/lib/auth/viewer";
import { StoreError, reviewableLearners } from "@/lib/attempts/store";
import { canAccessThread, nextReadMarker, replySender, unreadByQuestion, type Reply, type ReplyRole } from "@/lib/replies/logic";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { readMarksQuietly } from "@/lib/placement/read-marks";
import { threadReadPoint } from "@/lib/placement/tracking";

/**
 * Data access for reply threads. Every function takes the verified viewer and
 * checks thread access here, because the service-role client bypasses RLS.
 * Only answer_replies and reply_reads are touched: never attempts, reviews,
 * drafts or anything that drives the queue or progress.
 */

function db() {
  if (!isSupabaseConfigured()) throw new StoreError("Saving is not connected yet.");
  return createServiceClient();
}

/** True when migration 0007 has not been applied yet. */
function missingTable(error: { code?: string; message: string } | null) {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /answer_replies|reply_reads/.test(error.message)));
}

function failed(what: string, error: { message: string }): never {
  console.error(`[replies] ${what} failed: ${error.message}`);
  throw new StoreError(`Could not ${what}. Please try again.`);
}

async function assertAccess(viewer: Viewer, learnerId: string) {
  const reviewable = viewer.role === "reviewer" ? await reviewableLearners(viewer.userId) : [];
  if (!canAccessThread(viewer, learnerId, reviewable)) throw new StoreError("You do not have access to this conversation.");
}

type ReplyRow = { id: string; learner_clerk_user_id: string; question_id: string; sender_clerk_user_id: string; sender_role: ReplyRole; body: string; attempt_id: string | null; created_at: string };

const toReply = (row: ReplyRow): Reply => ({
  id: row.id,
  learnerId: row.learner_clerk_user_id,
  questionId: row.question_id,
  senderId: row.sender_clerk_user_id,
  senderRole: row.sender_role,
  body: row.body,
  attemptId: row.attempt_id,
  createdAt: row.created_at,
});

export type LearnerThreads = { replies: Reply[]; reads: Map<string, string> };

/**
 * All of one learner's threads plus this viewer's read markers.
 * Returns null when replies are not set up yet (migration 0007 not applied).
 */
export async function loadThreads(viewer: Viewer, learnerId: string): Promise<LearnerThreads | null> {
  await assertAccess(viewer, learnerId);
  const client = db();
  const [replies, reads] = await Promise.all([
    client.from("answer_replies").select("*").eq("learner_clerk_user_id", learnerId).order("created_at"),
    client.from("reply_reads").select("question_id, last_read_at").eq("clerk_user_id", viewer.userId).eq("learner_clerk_user_id", learnerId),
  ]);
  if (missingTable(replies.error) || missingTable(reads.error)) return null;
  if (replies.error) failed("load replies", replies.error);
  if (reads.error) failed("load reply status", reads.error);
  const all = (replies.data as ReplyRow[]).map(toReply);
  const legacy = new Map((reads.data as { question_id: string; last_read_at: string }[]).map((row) => [row.question_id, row.last_read_at]));
  // Placement Test threads stay new until "Mark as read" (0011); introductory threads keep the old rule.
  const placementIds = [...new Set(all.filter((reply) => reply.questionId.startsWith("pt-")).map((reply) => reply.questionId))];
  if (placementIds.length) {
    const marks = await readMarksQuietly(viewer, learnerId);
    for (const questionId of placementIds) {
      const point = threadReadPoint(legacy.get(questionId), all.filter((reply) => reply.questionId === questionId && reply.senderId !== viewer.userId), marks);
      if (point) legacy.set(questionId, point);
      else legacy.delete(questionId);
    }
  }
  return { replies: all, reads: legacy };
}

/** Same as loadThreads but never throws; for indicators that must not break a page. */
export async function loadThreadsQuietly(viewer: Viewer, learnerId: string) {
  return loadThreads(viewer, learnerId).catch(() => null);
}

/** Adds a reply. The sender is the verified viewer; the database re-checks it. */
export async function sendReply(viewer: Viewer, input: { learnerId: string; questionId: string; attemptId: string | null; body: string }) {
  await assertAccess(viewer, input.learnerId);
  const sender = replySender(viewer);
  if (!sender) throw new StoreError("This account cannot send messages.");
  const client = db();
  if (input.attemptId) {
    const owned = await client.from("question_attempts").select("id").eq("id", input.attemptId).eq("clerk_user_id", input.learnerId).eq("question_id", input.questionId).limit(1);
    if (owned.error) failed("check the answer", owned.error);
    if (!owned.data?.length) throw new StoreError("That answer was not found.");
  }
  const inserted = await client.from("answer_replies").insert({
    learner_clerk_user_id: input.learnerId,
    question_id: input.questionId,
    sender_clerk_user_id: sender.senderId,
    sender_role: sender.senderRole,
    body: input.body,
    attempt_id: input.attemptId,
  });
  if (missingTable(inserted.error)) throw new StoreError("Messages are not set up yet. Ask David to apply database migration 0007.");
  if (inserted.error) failed("send your reply", inserted.error);
}

/** Records that the viewer has opened a thread up to a given reply time. Never changes the replies. */
export async function markThreadRead(viewer: Viewer, learnerId: string, questionId: string, upTo: string) {
  await assertAccess(viewer, learnerId);
  const client = db();
  const current = await client
    .from("reply_reads")
    .select("last_read_at")
    .eq("clerk_user_id", viewer.userId)
    .eq("learner_clerk_user_id", learnerId)
    .eq("question_id", questionId)
    .limit(1);
  if (missingTable(current.error)) return;
  if (current.error) failed("record that you read the replies", current.error);
  const next = nextReadMarker((current.data as { last_read_at: string }[])[0]?.last_read_at, upTo);
  if (!next) return;
  const saved = await client
    .from("reply_reads")
    .upsert({ clerk_user_id: viewer.userId, learner_clerk_user_id: learnerId, question_id: questionId, last_read_at: next });
  if (saved.error) failed("record that you read the replies", saved.error);
}

/**
 * New replies from the other person, for dashboard indicators. Kept separate
 * from review and queue counts. Null when replies are unavailable.
 */
export async function unreadReplySummary(viewer: Viewer): Promise<{ total: number; questionIds: string[] } | null> {
  if (!isSupabaseConfigured() || (viewer.role !== "learner" && viewer.role !== "reviewer")) return null;
  try {
    const learners = viewer.role === "learner" ? [viewer.userId] : await reviewableLearners(viewer.userId);
    let total = 0;
    const questionIds = new Set<string>();
    for (const learnerId of learners) {
      const threads = await loadThreads(viewer, learnerId);
      if (!threads) return null;
      for (const [questionId, count] of unreadByQuestion(threads.replies, viewer.userId, threads.reads)) {
        total += count;
        questionIds.add(questionId);
      }
    }
    return { total, questionIds: [...questionIds] };
  } catch {
    return null;
  }
}
