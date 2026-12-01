import "server-only";

import { clerkClient } from "@clerk/nextjs/server";
import { parseTestAccount } from "@/lib/auth/roles";

/** Which of these users are marked as test accounts in Clerk. Unknown users count as real (never hidden by mistake). */
export async function testAccountIds(userIds: string[]): Promise<Set<string>> {
  const client = await clerkClient();
  const flagged = new Set<string>();
  for (const id of new Set(userIds)) {
    try {
      if (parseTestAccount((await client.users.getUser(id)).publicMetadata)) flagged.add(id);
    } catch {
      // Not found or Clerk unavailable: treat as a real account.
    }
  }
  return flagged;
}
