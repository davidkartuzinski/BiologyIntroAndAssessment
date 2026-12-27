import type { Role } from "./roles.ts";

/**
 * Where each person lands. Pure, so the rules are unit-tested.
 * A learner goes to the Student Dashboard, a reviewer to the Review Queue
 * (the Coach Dashboard's working page). An account with no role yet has signed
 * up but is not approved: it goes to the waiting page and can open nothing else.
 */
export const WAITING_PATH = "/waiting";

export function dashboardFor(role: Role | null): string {
  if (role === null) return WAITING_PATH;
  return role === "reviewer" ? "/study/review" : "/study";
}

/** The home page: signed-out visitors see it; anyone signed in is sent to their dashboard. */
export function homeRedirect(signedIn: boolean, role: Role | null): string | null {
  return signedIn ? dashboardFor(role) : null;
}
