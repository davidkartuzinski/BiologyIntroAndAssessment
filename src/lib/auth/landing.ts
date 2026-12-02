import type { Role } from "./roles.ts";

/**
 * Where each person lands. Pure, so the rules are unit-tested.
 * A learner goes to the Student Dashboard, a reviewer to the Review Queue
 * (the Coach Dashboard's working page). An account with no role yet (signed up,
 * not yet approved in Clerk) goes to /study, exactly where the home page's
 * old "Continue studying" button took it; pages there still check the role.
 */
export function dashboardFor(role: Role | null): string {
  return role === "reviewer" ? "/study/review" : "/study";
}

/** The home page: signed-out visitors see it; anyone signed in is sent to their dashboard. */
export function homeRedirect(signedIn: boolean, role: Role | null): string | null {
  return signedIn ? dashboardFor(role) : null;
}
