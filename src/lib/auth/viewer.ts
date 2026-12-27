import "server-only";

import { auth, currentUser } from "@clerk/nextjs/server";
import { forbidden, redirect } from "next/navigation";
import { WAITING_PATH } from "@/lib/auth/landing";
import { parseRole, type Role } from "@/lib/auth/roles";

export type Viewer = { userId: string; role: Role };

/**
 * Server-side identity. The user id comes from the verified Clerk session;
 * the role is read fresh from Clerk's backend (currentUser), so a role change
 * in the dashboard applies on the next request with no token configuration.
 *
 * This is also the one approval check. An account with no role has signed up
 * but has not been approved, so it is sent to the waiting page before any
 * study content is loaded. Every page and action under /study goes through
 * here (tests/approval.test.ts checks that they do).
 */
export async function getViewer(): Promise<Viewer> {
  const { userId } = await auth.protect();
  const user = await currentUser();
  const role = user ? parseRole(user.publicMetadata) : null;
  if (!role) redirect(WAITING_PATH);
  return { userId, role };
}

export async function requireRole(role: Role): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer.role !== role) forbidden();
  return viewer;
}
