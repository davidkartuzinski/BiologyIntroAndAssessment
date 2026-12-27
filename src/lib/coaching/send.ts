import "server-only";

import type { Email } from "@/lib/coaching/email.ts";
import { mailRule, mayEmail, type MailSwitch } from "@/lib/coaching/rules.ts";
import { site } from "@/site/site";

const ENDPOINT = "https://api.resend.com/emails";
const RETRY = new Set([409, 429, 500, 502, 503, 504]);

/** The sender, and where "don't email me again" leads. */
const KINDS: Record<MailSwitch, { from: string; stopPath: string }> = {
  LIVE_COACH_EMAILS: { from: site.mail.from, stopPath: "/coach/stop" },
  NOTIFICATION_EMAILS: { from: site.mail.notificationsFrom, stopPath: "/notifications/stop" },
};

/**
 * Sends one email through Resend and says whether it was accepted. This is the
 * only place that sends. The address and the wording are never logged.
 */
export async function sendEmail({ mail = "LIVE_COACH_EMAILS", to, email, id, stopToken }: { mail?: MailSwitch; to: string; email: Email; id: string; stopToken: string | null }): Promise<boolean> {
  if (!mayEmail(mailRule(process.env, mail), to)) return false;
  const { from, stopPath } = KINDS[mail];
  const request = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`,
      "Content-Type": "application/json",
      // With the same key Resend never sends twice, so trying again after a lost answer is safe.
      "Idempotency-Key": id,
    },
    body: JSON.stringify({
      from,
      to: [to],
      ...email,
      // Only the delivery test has no link: it goes to addresses the site's owner listed.
      ...(stopToken && {
        headers: {
          "List-Unsubscribe": `<${site.url}${stopPath}/${stopToken}/one-click>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }),
    }),
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(ENDPOINT, { ...request, signal: AbortSignal.timeout(8000) });
      if (response.ok) return true;
      console.error(`[email] ${id}: Resend answered ${response.status}`);
      if (!RETRY.has(response.status)) return false;
    } catch (error) {
      console.error(`[email] ${id}: no answer from Resend (${error instanceof Error ? error.name : "unknown"})`);
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
  }
  return false;
}
