import { parseRole, type Role } from "./roles.ts";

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
