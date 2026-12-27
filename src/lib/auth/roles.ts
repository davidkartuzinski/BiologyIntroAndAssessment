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
 * An Administrator is a reviewer with "administrator": true beside the role.
 * It is a second key, not a third role, so everything a reviewer can do keeps
 * working, and a version of the site that does not know the key still sees a
 * reviewer. Only the exact value true counts, and never without the role.
 */
export function parseAdministrator(publicMetadata: unknown): boolean {
  return parseRole(publicMetadata) === "reviewer" && (publicMetadata as Record<string, unknown>).administrator === true;
}

/** What a person is called on the People page. */
export type AccountRole = "student" | "reviewer" | "administrator";

export function accountRole(publicMetadata: unknown): AccountRole | null {
  const role = parseRole(publicMetadata);
  if (role === "learner") return "student";
  return parseAdministrator(publicMetadata) ? "administrator" : role;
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
