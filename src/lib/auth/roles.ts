/**
 * Pure role parsing. The role comes only from Clerk *public* metadata, which
 * users cannot edit themselves (only the dashboard or the backend API can).
 * Anything missing or unrecognised is treated as no role: never reviewer.
 */
export type Role = "learner" | "reviewer";

export function parseRole(publicMetadata: unknown): Role | null {
  if (!publicMetadata || typeof publicMetadata !== "object") return null;
  const role = (publicMetadata as Record<string, unknown>).role;
  return role === "learner" || role === "reviewer" ? role : null;
}

/**
 * Test accounts are marked in Clerk *public* metadata with "testAccount": true
 * (set in the Clerk dashboard; users cannot change it). Only the exact value
 * true counts. Test accounts are labelled in the review queue and left out of
 * exports and summaries.
 */
export function parseTestAccount(publicMetadata: unknown): boolean {
  return Boolean(publicMetadata && typeof publicMetadata === "object" && (publicMetadata as Record<string, unknown>).testAccount === true);
}
