import "server-only";

import { clerkClient } from "@clerk/nextjs/server";
import { approvalOf, canDecide, metadataFor, metadataForRole, roleChangeProblem, type Approval, type Decision, type NewRole } from "@/lib/auth/approval-rules";
import { accountRole, parseAdministrator, parseTestAccount, type AccountRole } from "@/lib/auth/roles";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";

/** Sign-ups: who is waiting, and approving or declining them. Accounts live in Clerk. */

export type SignUp = { userId: string; name: string; email: string; signedUpAt: string; approval: Exclude<Approval, "approved"> };

const PAGE = 100;
/** Reading stops here, so one page view can never start an endless run of requests. */
const MAX_PAGES = 20;

type Account = Awaited<ReturnType<Awaited<ReturnType<typeof clerkClient>>["users"]["getUserList"]>>["data"][number];

/** Every account, newest first. `complete` is false if there were too many to read. */
async function listAccounts(): Promise<{ accounts: Account[]; complete: boolean }> {
  const { users } = await clerkClient();
  const accounts: Account[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, totalCount } = await users.getUserList({ limit: PAGE, offset: page * PAGE, orderBy: "-created_at" });
    accounts.push(...data);
    if (data.length < PAGE || (page + 1) * PAGE >= totalCount) return { accounts, complete: true };
  }
  return { accounts, complete: false };
}

function describe(user: Account) {
  const email = user.primaryEmailAddress?.emailAddress ?? "No email address";
  return { userId: user.id, name: user.fullName ?? user.username ?? email, email };
}

/** Everyone without a role. */
export async function listSignUps(): Promise<{ signUps: SignUp[]; complete: boolean }> {
  const { accounts, complete } = await listAccounts();
  const signUps = accounts.flatMap((user): SignUp[] => {
    const approval = approvalOf(user.publicMetadata);
    return approval === "approved" ? [] : [{ ...describe(user), signedUpAt: new Date(user.createdAt).toISOString(), approval }];
  });
  return { signUps, complete };
}

export type Person = { userId: string; name: string; email: string; role: AccountRole; testAccount: boolean };

/** Everyone with a role: administrators first, then reviewers, then students. */
export async function listPeople(): Promise<{ people: Person[]; complete: boolean }> {
  const { accounts, complete } = await listAccounts();
  const order: AccountRole[] = ["administrator", "reviewer", "student"];
  const people = accounts.flatMap((user): Person[] => {
    const role = accountRole(user.publicMetadata);
    return role ? [{ ...describe(user), role, testAccount: parseTestAccount(user.publicMetadata) }] : [];
  });
  return { people: people.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || a.name.localeCompare(b.name)), complete };
}

export async function waitingCount(): Promise<number> {
  return (await listSignUps()).signUps.filter((person) => person.approval === "waiting").length;
}

export class ApprovalError extends Error {}

/** Links a student to an Administrator, so their work can be graded once they agree in Settings. */
async function linkStudent(administratorId: string, userId: string) {
  if (!isSupabaseConfigured()) throw new ApprovalError("The database is not connected, so nothing was changed.");
  const { error } = await createServiceClient()
    .from("reviewer_assignments")
    .upsert({ reviewer_clerk_user_id: administratorId, learner_clerk_user_id: userId }, { onConflict: "reviewer_clerk_user_id,learner_clerk_user_id", ignoreDuplicates: true });
  if (error) {
    console.error("[approvals] assign failed", error.message);
    throw new ApprovalError("The change could not be saved. Nothing was changed; please try again.");
  }
}

/** The caller must already be checked as an Administrator (getViewer). */
export async function decideSignUp(administratorId: string, userId: string, decision: Decision) {
  const { users } = await clerkClient();
  const user = await users.getUser(userId).catch(() => null);
  if (!user) throw new ApprovalError("This account no longer exists. Reload the page to see the current list.");
  if (!canDecide(user.publicMetadata)) throw new ApprovalError("This person has already been approved. Reload the page to see the current list.");
  if (decision === "approve") {
    // Link first: a failure then leaves the person waiting, not half approved.
    await linkStudent(administratorId, userId);
  }
  await users.updateUserMetadata(userId, { publicMetadata: metadataFor(decision) });
}

/** Changes the role of someone who is already approved. The caller must already be checked as an Administrator (getViewer). */
export async function changeRole(administratorId: string, userId: string, role: NewRole) {
  const { users } = await clerkClient();
  const user = await users.getUser(userId).catch(() => null);
  if (!user) throw new ApprovalError("This account no longer exists. Reload the page to see the current list.");
  const before = accountRole(user.publicMetadata);
  const problem = roleChangeProblem({ administratorId, userId, current: user.publicMetadata });
  if (problem || !before) throw new ApprovalError(problem ?? "This person has not been approved.");
  if (before === role) return;
  if (role === "student") await linkStudent(administratorId, userId);
  await users.updateUserMetadata(userId, { publicMetadata: metadataForRole(role) });
  if (before !== "administrator") return;
  // Two administrators could remove each other at the same moment. Put this one back if that happened, so one is always left.
  const caller = await users.getUser(administratorId).catch(() => null);
  if (!parseAdministrator(caller?.publicMetadata)) {
    await users.updateUserMetadata(userId, { publicMetadata: metadataForRole("administrator") });
    throw new ApprovalError("Your own role changed while you were saving, so this change was undone.");
  }
}
