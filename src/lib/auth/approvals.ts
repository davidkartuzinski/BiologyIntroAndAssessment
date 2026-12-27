import "server-only";

import { clerkClient } from "@clerk/nextjs/server";
import { ConsentError, getAccountConsent, getAccountConsents, recordParentCheck, recordWithdrawal } from "@/lib/auth/account-consents";
import { consentProblem, type AccountConsent } from "@/lib/auth/consent-rules";
import { approvalOf, canDecide, metadataFor, metadataForRole, roleChangeProblem, WITHDRAWN_METADATA, type Approval, type Decision, type NewRole } from "@/lib/auth/approval-rules";
import { accountRole, parseAdministrator, parseTestAccount, type AccountRole } from "@/lib/auth/roles";
import { closeInvitations } from "@/lib/coaching/store";
import { recordConsents } from "@/lib/attempts/store";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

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

/** Who agreed for each person, or null when that cannot be read. Without it nobody can be approved. */
export async function listAgreements(signUps: SignUp[]): Promise<Map<string, AccountConsent> | null> {
  return getAccountConsents(signUps.map((person) => person.userId)).catch(() => null);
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

/** People waiting, including accounts a parent or guardian has closed: those may have asked for deletion. */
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

/**
 * The caller must already be checked as an Administrator (getViewer).
 * Nobody is approved without an agreement on record, and nobody under 18
 * without the Administrator having checked with the parent or guardian.
 */
export async function decideSignUp(administratorId: string, userId: string, decision: Decision, checkedWith: string | null = null) {
  const { users } = await clerkClient();
  const user = await users.getUser(userId).catch(() => null);
  if (!user) throw new ApprovalError("This account no longer exists. Reload the page to see the current list.");
  if (!canDecide(user.publicMetadata)) throw new ApprovalError("This person has already been approved. Reload the page to see the current list.");
  if (decision === "approve") {
    const consent = await getAccountConsent(userId).catch((error: unknown) => {
      if (error instanceof ConsentError) throw new ApprovalError("The agreement for this account could not be read, so nothing was changed. Please try again.");
      throw error;
    });
    const problem = consentProblem(consent, site.policyVersion, checkedWith);
    if (problem) throw new ApprovalError(problem);
    if (consent.status === "parent") {
      await recordParentCheck(administratorId, userId, site.policyVersion).catch(() => {
        throw new ApprovalError("Your check with the parent or guardian could not be saved, so nothing was changed. Please try again.");
      });
    }
    // Link first: a failure then leaves the person waiting, not half approved.
    await linkStudent(administratorId, userId);
  }
  await users.updateUserMetadata(userId, { publicMetadata: metadataFor(decision) });
}

/**
 * A parent or guardian takes back their agreement. The record is saved first,
 * then sharing is switched off and the account is closed. If a later step
 * fails, the same form can be sent again and finishes the job.
 */
export async function withdrawAgreement(userId: string, deletionRequested: boolean) {
  const { users } = await clerkClient();
  const user = await users.getUser(userId);
  const role = accountRole(user.publicMetadata);
  if (role && role !== "student") throw new ApprovalError("This is a staff account. Ask an administrator to close it.");
  const consent = await getAccountConsent(userId);
  if (!consent.guardian) throw new ApprovalError("There is no agreement by a parent or guardian on this account.");
  if (consent.status !== "withdrawn") await recordWithdrawal(userId, deletionRequested);
  await users.updateUserMetadata(userId, { publicMetadata: WITHDRAWN_METADATA });
  await recordConsents(userId, { ai_processing: false, reviewer_access: false, submission_emails: false });
  await closeInvitations(userId);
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
  if (role !== "student") await closeInvitations(userId);
  if (before !== "administrator") return;
  // Two administrators could remove each other at the same moment. Put this one back if that happened, so one is always left.
  const caller = await users.getUser(administratorId).catch(() => null);
  if (!parseAdministrator(caller?.publicMetadata)) {
    await users.updateUserMetadata(userId, { publicMetadata: metadataForRole("administrator") });
    throw new ApprovalError("Your own role changed while you were saving, so this change was undone.");
  }
}
