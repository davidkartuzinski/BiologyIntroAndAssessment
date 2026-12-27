import "server-only";

import { clerkClient } from "@clerk/nextjs/server";
import { approvalOf } from "@/lib/auth/approval-rules";
import { accountRole, type AccountRole } from "@/lib/auth/roles";
import { addressKey, mailRule, mayEmail, newLink } from "@/lib/coaching/rules.ts";
import { sendEmail } from "@/lib/coaching/send";
import { isStopped, mailSite } from "@/lib/coaching/store";
import { notificationEmail } from "@/lib/notifications/email.ts";
import type { Waiting } from "@/lib/notifications/rules.ts";
import { mailAddress } from "@/lib/notifications/store";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

/**
 * Sends the notification emails that are due. The schedule in vercel.json runs
 * it every ten minutes. Reading what is new never slows down a page, and a
 * problem here can never stop an answer or a message from being saved.
 */

type Row = Waiting & { clerk_user_id: string; role: AccountRole; covered_until: string; upto: string };
export type RunResult = { sent: number; failed: number; skipped: number };

export async function runNotifications(): Promise<RunResult> {
  const result: RunResult = { sent: 0, failed: 0, skipped: 0 };
  // Only the live site has a clock that counts. Previews share its database.
  if (process.env.VERCEL_ENV !== "production" || !isSupabaseConfigured()) return result;
  const db = createServiceClient();
  const people = () => db.from("notification_people");
  const rule = mailRule(process.env, "NOTIFICATION_EMAILS");
  if (rule === "off") {
    // Keep up while switched off, so that switching on never sends old news.
    const { error } = await people().update({ covered_until: new Date().toISOString() }).eq("site", site.id);
    if (error && error.code !== "42P01" && error.code !== "PGRST205") throw new Error(`keeping up failed: ${error.message}`);
    return result;
  }

  const { data, error } = await db.rpc("notifications_waiting", { p_site: site.id });
  if (error) throw new Error(`reading what is new failed: ${error.message}`);
  const { users } = await clerkClient();
  /** The account as it is now, or null when it no longer exists. Any other problem waits for the next run. */
  const account = (id: string) => users.getUser(id).catch((problem: unknown) => {
    if (problem && typeof problem === "object" && "status" in problem && problem.status === 404) return null;
    throw problem;
  });

  for (const row of data as Row[]) {
    try {
      const skip = async () => {
        const { error: skipError } = await people().update({ covered_until: row.upto }).eq("site", site.id).eq("clerk_user_id", row.clerk_user_id).eq("covered_until", row.covered_until);
        if (skipError) throw new Error(skipError.message);
        result.skipped++;
      };
      const user = await account(row.clerk_user_id);
      const to = user ? mailAddress(user) : null;
      // The role is read again here, because an account may have been closed or changed since this person was told.
      if (!user || !to || accountRole(user.publicMetadata) !== row.role || !mayEmail(rule, to) || (await isStopped(addressKey(to)))) {
        await skip();
        continue;
      }
      const applicants = await Promise.all(row.sign_ups.map(account));
      const sign_ups = row.sign_ups.filter((_, index) => applicants[index] && approvalOf(applicants[index].publicMetadata) === "waiting");
      const { token, hash } = newLink();
      const email = notificationEmail(mailSite(), { role: row.role, waiting: { ...row, sign_ups }, token });
      if (!email) {
        await skip();
        continue;
      }
      // Claimed first: if this stops halfway, one email is lost and the news is still on the site. The other way round, it could be sent twice.
      const { data: claimed, error: claimError } = await db.rpc("claim_notification", { p_site: site.id, p_user: row.clerk_user_id, p_covered_until: row.covered_until, p_upto: row.upto, p_stop_hash: hash });
      if (claimError?.message.includes("notification:site_limit")) {
        console.warn("[notifications] the daily limit is reached; the rest waits");
        break;
      }
      if (claimError) throw new Error(claimError.message);
      if (!claimed) continue;
      if (await sendEmail({ mail: "NOTIFICATION_EMAILS", to, email, id: `notification/${claimed}`, stopToken: token })) {
        result.sent++;
        continue;
      }
      result.failed++;
      // Put the marker back, so that the news is tried again in an hour.
      await db.from("notification_emails").update({ failed: true }).eq("id", claimed);
      await people().update({ covered_until: row.covered_until }).eq("site", site.id).eq("clerk_user_id", row.clerk_user_id).eq("covered_until", row.upto);
    } catch (problem) {
      // One person's problem must not stop the others.
      result.failed++;
      console.error(`[notifications] one person was left for the next run: ${problem instanceof Error ? problem.message : "unknown"}`);
    }
  }
  return result;
}
