import "server-only";

import type { Viewer } from "@/lib/auth/viewer";
import { StoreError, reviewableLearners } from "@/lib/attempts/store";
import { canAccessThread } from "@/lib/replies/logic";
import { latestMarks, type ReadKind, type ReadMark, type ReadState } from "@/lib/placement/tracking";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";

/**
 * "Mark as read" history for the Placement Test (0011). Append-only: each
 * press adds a row; the latest row per person and item wins. Every function
 * checks the verified viewer, because the service-role client bypasses RLS.
 * Only read_marks is written: never attempts, reviews, replies or the queue.
 */

const UUID = /^[0-9a-f-]{36}$/i;

function db() {
  if (!isSupabaseConfigured()) throw new StoreError("Saving is not connected yet.");
  return createServiceClient();
}

/** True when migration 0011 has not been applied yet. */
function missingTable(error: { code?: string; message: string } | null) {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /read_marks/.test(error.message)));
}

async function assertAccess(viewer: Viewer, learnerId: string) {
  const reviewable = viewer.role === "reviewer" ? await reviewableLearners(viewer.userId) : [];
  if (!canAccessThread(viewer, learnerId, reviewable)) throw new StoreError("You do not have access to this learner.");
}

/**
 * This viewer's read marks about one learner's placement items. Empty when
 * 0011 is not applied (then the older records decide what is new).
 */
export async function readMarks(viewer: Viewer, learnerId: string): Promise<Map<string, ReadState>> {
  await assertAccess(viewer, learnerId);
  const result = await db()
    .from("read_marks")
    .select("item_kind, item_id, state, created_at")
    .eq("clerk_user_id", viewer.userId)
    .eq("learner_clerk_user_id", learnerId);
  if (missingTable(result.error)) return new Map();
  if (result.error) {
    console.error(`[read-marks] load failed: ${result.error.message}`);
    throw new StoreError("Could not load what is new. Please try again.");
  }
  const rows = (result.data as { item_kind: ReadKind; item_id: string; state: ReadState; created_at: string }[]).map(
    (row): ReadMark => ({ kind: row.item_kind, itemId: row.item_id, state: row.state, createdAt: row.created_at }),
  );
  return latestMarks(rows);
}

/** Same as readMarks but never throws; for indicators that must not break a page. */
export async function readMarksQuietly(viewer: Viewer, learnerId: string) {
  return readMarks(viewer, learnerId).catch(() => new Map<string, ReadState>());
}

/** Which kinds each role may mark: David marks answers and replies; Lauren marks results and replies. */
export const KINDS_FOR: Record<"learner" | "reviewer", ReadKind[]> = { reviewer: ["answer", "reply"], learner: ["result", "reply"] };

/**
 * Keeps only item ids that are this learner's Placement Test items of that
 * kind, and that this viewer may mark (a reply must be from the other person).
 */
async function ownedItems(viewer: Viewer, learnerId: string, kind: ReadKind, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const client = db();
  if (kind === "answer") {
    const result = await client.from("question_attempts").select("id, question_id").in("id", ids).eq("clerk_user_id", learnerId);
    if (result.error) throw new StoreError("Could not check those answers.");
    return (result.data as { id: string; question_id: string }[]).filter((row) => row.question_id.startsWith("pt-")).map((row) => row.id);
  }
  if (kind === "result") {
    const result = await client
      .from("human_reviews")
      .select("id, question_attempts!inner(clerk_user_id, question_id)")
      .in("id", ids)
      .eq("question_attempts.clerk_user_id", learnerId);
    if (result.error) throw new StoreError("Could not check those results.");
    return (result.data as unknown as { id: string; question_attempts: { question_id: string } }[])
      .filter((row) => row.question_attempts.question_id.startsWith("pt-"))
      .map((row) => row.id);
  }
  const result = await client.from("answer_replies").select("id, question_id, sender_clerk_user_id").in("id", ids).eq("learner_clerk_user_id", learnerId);
  if (missingTable(result.error)) return [];
  if (result.error) throw new StoreError("Could not check those messages.");
  return (result.data as { id: string; question_id: string; sender_clerk_user_id: string }[])
    .filter((row) => row.question_id.startsWith("pt-") && row.sender_clerk_user_id !== viewer.userId)
    .map((row) => row.id);
}

/** Adds read (or unread) marks. Items that are not this learner's placement items are ignored. Returns how many were marked. */
export async function addReadMarks(viewer: Viewer, learnerId: string, items: { kind: ReadKind; itemId: string }[], state: ReadState): Promise<number> {
  if (viewer.role !== "learner" && viewer.role !== "reviewer") throw new StoreError("This account cannot mark items read.");
  await assertAccess(viewer, learnerId);
  const allowed = KINDS_FOR[viewer.role];
  const rows: { clerk_user_id: string; learner_clerk_user_id: string; item_kind: ReadKind; item_id: string; state: ReadState }[] = [];
  for (const kind of allowed) {
    const ids = [...new Set(items.filter((item) => item.kind === kind && UUID.test(item.itemId)).map((item) => item.itemId))].slice(0, 200);
    for (const id of await ownedItems(viewer, learnerId, kind, ids)) {
      rows.push({ clerk_user_id: viewer.userId, learner_clerk_user_id: learnerId, item_kind: kind, item_id: id, state });
    }
  }
  if (rows.length === 0) return 0;
  const inserted = await db().from("read_marks").insert(rows);
  if (missingTable(inserted.error)) throw new StoreError("Mark as read needs database migration 0011 on this database.");
  if (inserted.error) {
    console.error(`[read-marks] save failed: ${inserted.error.message}`);
    throw new StoreError("Could not save that. Please try again.");
  }
  return rows.length;
}
