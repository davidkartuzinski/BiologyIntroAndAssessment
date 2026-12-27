import "server-only";

import { clerkClient } from "@clerk/nextjs/server";
import { approvalOf, canDecide, metadataFor, type Approval, type Decision } from "@/lib/auth/approval-rules";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";

/** Sign-ups: who is waiting, and approving or declining them. Accounts live in Clerk. */

export type SignUp = { userId: string; name: string; email: string; signedUpAt: string; approval: Exclude<Approval, "approved"> };

const PAGE = 100;
/** Reading stops here, so one page view can never start an endless run of requests. */
const MAX_PAGES = 20;

/** Everyone without a role, newest first. `complete` is false if there were too many accounts to read. */
export async function listSignUps(): Promise<{ signUps: SignUp[]; complete: boolean }> {
  const { users } = await clerkClient();
  const signUps: SignUp[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, totalCount } = await users.getUserList({ limit: PAGE, offset: page * PAGE, orderBy: "-created_at" });
    for (const user of data) {
      const approval = approvalOf(user.publicMetadata);
      if (approval === "approved") continue;
      const email = user.primaryEmailAddress?.emailAddress ?? "No email address";
      signUps.push({ userId: user.id, name: user.fullName ?? user.username ?? email, email, signedUpAt: new Date(user.createdAt).toISOString(), approval });
    }
    if (data.length < PAGE || (page + 1) * PAGE >= totalCount) return { signUps, complete: true };
  }
  return { signUps, complete: false };
}

export async function waitingCount(): Promise<number> {
  return (await listSignUps()).signUps.filter((person) => person.approval === "waiting").length;
}

export class ApprovalError extends Error {}

/** The caller must already be checked as an Administrator (requireRole or getViewer). */
export async function decideSignUp(administratorId: string, userId: string, decision: Decision) {
  const { users } = await clerkClient();
  const user = await users.getUser(userId).catch(() => null);
  if (!user) throw new ApprovalError("This account no longer exists. Reload the page to see the current list.");
  if (!canDecide(user.publicMetadata)) throw new ApprovalError("This person has already been approved. Reload the page to see the current list.");
  if (decision === "approve") {
    // First link the student to the Administrator, so their work can be graded once they agree in Settings.
    // Doing this before the role means a failure leaves the person waiting, not half approved.
    if (!isSupabaseConfigured()) throw new ApprovalError("The database is not connected, so nobody was approved.");
    const { error } = await createServiceClient()
      .from("reviewer_assignments")
      .upsert({ reviewer_clerk_user_id: administratorId, learner_clerk_user_id: userId }, { onConflict: "reviewer_clerk_user_id,learner_clerk_user_id", ignoreDuplicates: true });
    if (error) {
      console.error("[approvals] assign failed", error.message);
      throw new ApprovalError("The approval could not be saved. This person is still waiting; please try again.");
    }
  }
  await users.updateUserMetadata(userId, { publicMetadata: metadataFor(decision) });
}
