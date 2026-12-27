import "server-only";

import { cache } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { accountRole, type AccountRole } from "@/lib/auth/roles";
import { addressKey, linkHash, mailRule, mayEmail } from "@/lib/coaching/rules.ts";
import { isStopped } from "@/lib/coaching/store";
import { KINDS, type Choices } from "@/lib/notifications/rules.ts";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

/**
 * Each person's choices about notification emails (migration 0019). A row is
 * made when the site tells them about the emails. Without a row they get none.
 */

export class NotificationError extends Error {}

const people = () => createServiceClient().from("notification_people");

function fail(action: string, error: { message: string }): never {
  console.error(`[notifications] ${action} failed: ${error.message}`);
  throw new NotificationError("Your choice could not be saved or read. Please try again.");
}

type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** The address we write to: the main one of the account, and only once its owner has confirmed it. */
export function mailAddress(user: Pick<User, "primaryEmailAddress">): string | null {
  const primary = user.primaryEmailAddress;
  return primary?.verification?.status === "verified" ? primary.emailAddress : null;
}

export type OwnNotifications = { role: AccountRole; address: string; choices: Choices; told: boolean; stopped: boolean };

/** For the signed-in person. Null while emails are off, or not open to their address during a test, or script 0019 has not been run. */
export const ownNotifications = cache(async (): Promise<OwnNotifications | null> => {
  const rule = mailRule(process.env, "NOTIFICATION_EMAILS");
  if (rule === "off" || !isSupabaseConfigured()) return null;
  const user = await currentUser();
  const role = user ? accountRole(user.publicMetadata) : null;
  const address = user ? mailAddress(user) : null;
  if (!user || !role || !address || !mayEmail(rule, address)) return null;
  const [{ data, error }, stopped] = await Promise.all([
    people().select(`role, ${KINDS.join(", ")}`).eq("site", site.id).eq("clerk_user_id", user.id).maybeSingle(),
    isStopped(addressKey(address)).catch(() => true),
  ]);
  if (error) {
    // Every page asks, so a missing table must not break the site.
    console.error(`[notifications] read failed: ${error.message}`);
    return null;
  }
  const row = data as unknown as (Choices & { role: AccountRole }) | null;
  const choices = Object.fromEntries(KINDS.map((kind) => [kind, row?.[kind] ?? true])) as Choices;
  return { role, address, choices, told: row?.role === role, stopped };
});

/** Remembers the role this person was told for, with their choices. News from before this moment is never emailed. */
export async function saveNotifications(userId: string, role: AccountRole, choices: Partial<Choices>) {
  const { error } = await people().upsert({ site: site.id, clerk_user_id: userId, role, ...choices, covered_until: new Date().toISOString() }, { onConflict: "site,clerk_user_id" });
  if (error) fail("save", error);
}

/** The account behind the stop link of an email. The link works for good. */
async function byStopLink(token: string): Promise<{ userId: string; stopped: boolean } | null> {
  const hash = linkHash(token);
  if (!hash || !isSupabaseConfigured()) return null;
  const { data, error } = await createServiceClient().from("notification_emails").select("clerk_user_id").eq("site", site.id).eq("stop_hash", hash).maybeSingle();
  if (error) fail("link lookup", error);
  if (!data) return null;
  const { data: row, error: rowError } = await people().select(KINDS.join(", ")).eq("site", site.id).eq("clerk_user_id", data.clerk_user_id).single();
  if (rowError) fail("link lookup", rowError);
  return { userId: data.clerk_user_id, stopped: KINDS.every((kind) => !(row as unknown as Choices)[kind]) };
}

export async function stopView(token: string): Promise<{ stopped: boolean } | null> {
  const found = await byStopLink(token);
  return found && { stopped: found.stopped };
}

/** Switches every kind off. The person can switch them on again in Settings. */
export async function stopNotifications(token: string): Promise<boolean> {
  const found = await byStopLink(token);
  if (!found) return false;
  const { error } = await people().update(Object.fromEntries(KINDS.map((kind) => [kind, false]))).eq("site", site.id).eq("clerk_user_id", found.userId);
  if (error) fail("stop", error);
  return true;
}
