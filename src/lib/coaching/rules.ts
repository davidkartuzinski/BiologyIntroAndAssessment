/**
 * Pure rules for Live Coaches: the people outside the site that a student
 * explains or shows something to. The limits on who may be emailed are in the
 * database (migration 0017), so nothing can go around them.
 */
import { createHash, randomBytes } from "node:crypto";

export const PARENT_LINK_DAYS = 14;
export const COACH_LINK_DAYS = 30;
export const MAX_NOTES = 2000;

export type InvitationState = "waiting_parent" | "refused" | "sending" | "sent" | "failed" | "cancelled" | "declined" | "stopped" | "expired" | "answered";
export type CoachReply = { outcome: "understood" | "study_more"; notes: string; listenAgain: boolean; futureLessons: boolean; courseNews: boolean };

export class CoachError extends Error {}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** A private link. Only the hash is stored, so the link cannot be read from the database. */
export function newLink() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sha256(token) };
}
export const linkHash = (token: string) => (/^[\w-]{43}$/.test(token) ? sha256(token) : null);

/**
 * One fingerprint per mailbox. "+word" and, for Gmail, dots are ignored, so a
 * different spelling of the same address cannot get past "don't email me again".
 */
export function addressKey(email: string): string {
  const [name, domain] = email.trim().toLowerCase().split("@");
  const gmail = domain === "gmail.com" || domain === "googlemail.com";
  const plain = name.split("+")[0] || name;
  return sha256(`${gmail ? plain.replaceAll(".", "") : plain}@${gmail ? "gmail.com" : domain}`);
}

/** One plain address and nothing that could be read as a second one. */
export function readEmail(raw: unknown): string | null {
  const email = String(raw ?? "").trim();
  return email.length <= 254 && /^[a-z0-9_%+'-]+(\.[a-z0-9_%+'-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(email) ? email : null;
}

/** Letters, spaces, hyphens and apostrophes only: names go into an email, so they must not carry a link or a message. */
export function readName(raw: unknown): string | null {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  return name.length <= 40 && /^\p{L}[\p{L}\p{M}'’ -]*$/u.test(name) ? name : null;
}

/** Each kind of email has its own switch in Vercel, so one can be tested or stopped without the other. */
export type MailSwitch = "LIVE_COACH_EMAILS" | "NOTIFICATION_EMAILS";

/**
 * Who may be emailed: nobody, anyone, or only the listed addresses (for a
 * test). A switch is "on", a list of addresses, or empty for off.
 * Previews share the live database, so only the live site ever sends.
 */
export type MailRule = "off" | "on" | string[];
export function mailRule(env: Record<string, string | undefined>, name: MailSwitch = "LIVE_COACH_EMAILS"): MailRule {
  const setting = env[name]?.trim().toLowerCase() ?? "";
  if (env.VERCEL_ENV !== "production" || !env.RESEND_API_KEY?.trim() || setting === "off") return "off";
  if (setting === "on") return "on";
  const addresses = setting.split(",").flatMap((address) => readEmail(address) ?? []);
  return addresses.length > 0 ? addresses : "off";
}
export const mayEmail = (rule: MailRule, email: string) => rule === "on" || (Array.isArray(rule) && rule.includes(email.trim().toLowerCase()));

/** The state as it is now: a link past its last day counts as expired, even before the database says so. */
export function currentState(row: { state: InvitationState; created_at: string; sent_at: string | null }, now = Date.now()): InvitationState {
  const older = (from: string | null, days: number) => from !== null && now - Date.parse(from) > days * 86_400_000;
  if (row.state === "waiting_parent" && older(row.created_at, PARENT_LINK_DAYS)) return "expired";
  if (row.state === "sent" && older(row.sent_at, COACH_LINK_DAYS)) return "expired";
  return row.state;
}
export const isOpen = (state: InvitationState) => state === "waiting_parent" || state === "sending" || state === "sent";

const REFUSALS: Record<string, string> = {
  lesson_closed: "This lesson is closed or was updated. Reload the page, then try again.",
  no_agreement: "We can’t email a coach for this account yet. Ask your teacher to check who agreed to it.",
  stopped: "This person can’t be emailed from this site. Choose someone else.",
  parent_stopped: "Your parent or guardian has asked us not to email them, so we can’t ask them about a coach. Talk to them and to your teacher.",
  already_asked: "You have already asked someone for this activity. Reload the page to see it.",
  already_answered: "Your coach has already replied about this activity.",
  activity_limit: "You have asked three times for this activity, which is the most we allow.",
  day_limit: "You can ask ten times a day. Try again tomorrow.",
  month_limit: "You can ask 60 times in 30 days. Try again later.",
  site_limit: "The site has sent all its coach emails for today. Try again tomorrow.",
  address_limit: "This person has had several requests lately. Choose someone else, or try again next month.",
  needs_yes: "You have already emailed this person. We email them again only after they reply and say they’d like that. Choose someone else for now.",
};
/** The sentence for a refusal by the database trigger, or null for any other error. */
export function refusal(message: string): string | null {
  const code = /coach:(\w+)/.exec(message)?.[1];
  return code ? (REFUSALS[code] ?? null) : null;
}

export function parseReply(form: { get(name: string): unknown }): { ok: true; reply: CoachReply } | { ok: false; message: string } {
  const outcome = form.get("outcome");
  if (outcome !== "understood" && outcome !== "study_more") return { ok: false, message: "Choose how it went." };
  const notes = String(form.get("notes") ?? "").trim();
  if (notes.length > MAX_NOTES) return { ok: false, message: `Keep your notes under ${MAX_NOTES.toLocaleString("en-GB")} characters.` };
  const ticked = (name: string) => form.get(name) === "on";
  return { ok: true, reply: { outcome, notes, listenAgain: ticked("listenAgain"), futureLessons: ticked("futureLessons"), courseNews: ticked("courseNews") } };
}
