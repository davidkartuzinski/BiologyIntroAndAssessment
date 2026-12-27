import { accountRole, parseRole, type AccountRole, type Role } from "./roles.ts";

/**
 * Pure approval rules. An account is approved when it has a role, declined
 * when an Administrator said no, and otherwise waiting.
 * Both live in Clerk public metadata, which people cannot edit themselves.
 */
export type Approval = "approved" | "declined" | "waiting";

export function approvalOf(publicMetadata: unknown): Approval {
  if (parseRole(publicMetadata)) return "approved";
  const declined = Boolean(publicMetadata && typeof publicMetadata === "object" && (publicMetadata as Record<string, unknown>).approval === "declined");
  return declined ? "declined" : "waiting";
}

export type Decision = "approve" | "decline";

/** Roles that can be given from the sign-ups list. Staff roles are deliberately not here. */
const NEW_ACCOUNT_ROLE: Role = "learner";

/** null removes a key when Clerk merges metadata. */
export function metadataFor(decision: Decision): { role: Role | null; approval: "declined" | null } {
  return decision === "approve" ? { role: NEW_ACCOUNT_ROLE, approval: null } : { role: null, approval: "declined" };
}

/** A decision is only for people who have no role yet, so this list can never change an existing person's access. */
export function canDecide(publicMetadata: unknown): boolean {
  return approvalOf(publicMetadata) !== "approved";
}

/** Set when a parent or guardian withdraws. Access closes, and the account is back on the waiting list so an Administrator sees it. */
export const WITHDRAWN_METADATA: { role: null; administrator: null; approval: null } = { role: null, administrator: null, approval: null };

/** What the People page can set. "none" closes the account's access; it then appears under Declined on Sign-ups. */
export type NewRole = AccountRole | "none";
export const NEW_ROLES: NewRole[] = ["student", "reviewer", "administrator", "none"];

export type RoleMetadata = { role: Role | null; administrator: true | null; approval: "declined" | null };

/** Always sets all three keys, so nothing is left over from the earlier role. null removes a key. */
export function metadataForRole(role: NewRole): RoleMetadata {
  if (role === "none") return { role: null, administrator: null, approval: "declined" };
  return { role: role === "student" ? "learner" : "reviewer", administrator: role === "administrator" ? true : null, approval: null };
}

/**
 * Why a change is refused, or null when it is allowed. Nobody changes their own
 * role, so the Administrator making a change is always still one afterwards.
 */
export function roleChangeProblem(change: { administratorId: string; userId: string; current: unknown }): string | null {
  if (change.administratorId === change.userId) return "You cannot change your own role. Ask another administrator.";
  if (accountRole(change.current) === null) return "This person has not been approved. Use Sign-ups first.";
  return null;
}
