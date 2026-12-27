import "server-only";

import { clerkClient } from "@clerk/nextjs/server";
import { hasLiveCoach } from "@/content/teaching-patterns/schema.ts";
import { reviewableLearners } from "@/lib/attempts/store";
import { ConsentError, getAccountConsent, recordAgreement } from "@/lib/auth/account-consents";
import { parseRole } from "@/lib/auth/roles";
import { coachEmail, deliveryTestEmail, parentEmail, topicOf, type Activity, type CoachBlock } from "@/lib/coaching/email.ts";
import { addressKey, CoachError, currentState, isOpen, linkHash, mailRule, mayEmail, newLink, readEmail, readName, refusal, type CoachReply, type InvitationState } from "@/lib/coaching/rules.ts";
import { sendEmail } from "@/lib/coaching/send";
import { lessonFileSchema, type LessonBlock } from "@/lib/lessons/format";
import type { PublicLesson } from "@/lib/lessons/published";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

/**
 * Live Coaches: asking, the parent's approval, the reply and "don't email me
 * again" (migration 0017). What a coach is told can give answers away, so
 * nothing here hands it to a student's page.
 */

type Row = {
  id: string; student_id: string; draft_id: string; subject: string; lesson_id: string; block_id: string;
  student_name: string; coach_name: string; coach_email: string | null; coach_key: string; knows_topic: boolean; parent_key: string | null;
  state: InvitationState; approved_at: string | null; created_at: string; sent_at: string | null; answered_at: string | null;
  outcome: CoachReply["outcome"] | null; notes: string | null; listen_again: boolean; future_lessons: boolean; course_news: boolean;
};
const COLUMNS = "id, student_id, draft_id, subject, lesson_id, block_id, student_name, coach_name, coach_email, coach_key, knows_topic, parent_key, state, approved_at, created_at, sent_at, answered_at, outcome, notes, listen_again, future_lessons, course_news";
const OPEN: InvitationState[] = ["waiting_parent", "sending", "sent"];

const invitations = () => createServiceClient().from("coach_invitations");
const missingTable = (error: { code?: string } | null) => error?.code === "42P01" || error?.code === "PGRST205";

function fail(action: string, error: { message: string }): never {
  const known = refusal(error.message);
  if (known) throw new CoachError(known);
  console.error(`[live coach] ${action} failed: ${error.message}`);
  throw new CoachError("Something went wrong on our side. Please try again.");
}

const coachBlock = (block: LessonBlock | undefined): CoachBlock | null => (block?.type === "teaching-pattern" && hasLiveCoach(block.pattern) ? (block as CoachBlock) : null);

/** The activity and what its coach is told, from the saved version the student was reading. Never give this to a student's page. */
async function loadActivity(draftId: string, blockId: string): Promise<Activity> {
  const { data, error } = await createServiceClient().from("lesson_drafts").select("content, private").eq("id", draftId).single();
  if (error) fail("lesson lookup", error);
  const parsed = lessonFileSchema.safeParse({ ...data.content, private: data.private });
  const block = parsed.success ? coachBlock(parsed.data.sections.flatMap((section) => section.blocks).find((candidate) => candidate.id === blockId)) : null;
  if (!parsed.success || !block) throw new CoachError("This lesson could not be opened. Please try again later.");
  return { lessonTitle: parsed.data.title, block, guidance: parsed.data.private.coaching?.find((entry) => entry.blockId === blockId) ?? null };
}

/** Moves a row on only if it is still in one of these states. False means someone else was first. */
async function move(id: string, from: InvitationState[], change: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await invitations().update(change).eq("id", id).in("state", from).select("id");
  if (error) fail("update", error);
  return data.length === 1;
}

export async function isStopped(key: string): Promise<boolean> {
  const { data, error } = await createServiceClient().from("coach_stops").select("address_key").eq("site", site.id).eq("address_key", key).maybeSingle();
  if (error) fail("stop lookup", error);
  return data !== null;
}

// The delivery test -----------------------------------------------------------

/** The addresses listed for a test. Empty when emails are off, or on for everyone. */
export function testAddresses(): string[] {
  const rule = mailRule(process.env);
  return Array.isArray(rule) ? rule : [];
}

const TEST_MINUTES = 5;

/** Emails the listed test addresses, at most once each in five minutes. Nobody can choose another address here. */
export async function sendDeliveryTest(): Promise<void> {
  const addresses = testAddresses();
  if (addresses.length === 0) throw new CoachError("No test address is set, so nothing was sent.");
  const slot = Math.floor(Date.now() / (TEST_MINUTES * 60_000));
  for (const to of addresses) {
    const key = addressKey(to);
    if (await isStopped(key)) throw new CoachError(`${to} asked for no more email, so we can’t write to it.`);
    // Resend drops a repeat of the same key, so a second press in the same five minutes sends nothing.
    if (!(await sendEmail({ to, email: deliveryTestEmail(mailSite()), id: `delivery-test-${key.slice(0, 16)}-${slot}`, stopToken: null }))) {
      throw new CoachError(`Resend did not accept the email to ${to}. The reason is in the site’s logs in Vercel.`);
    }
  }
}

// The student -----------------------------------------------------------------

/** What a student sees under an activity. No guidance and no other person's address. */
export type OwnInvitation = {
  id: string; coachName: string; coachEmail: string | null; state: InvitationState; sentAt: string | null;
  reply: { outcome: CoachReply["outcome"]; notes: string; listenAgain: boolean; at: string } | null;
};
export type Coaching = {
  /** False while emails are switched off. Earlier requests still show. */
  open: boolean;
  /** Who is responsible for the account. "ask" means nobody has said yet, and "closed" that a parent withdrew. */
  account: "adult" | "parent" | "ask" | "closed";
  blocks: Record<string, OwnInvitation>;
};

/** Null when there is nothing to show: emails are off and nobody was ever asked, or script 0017 has not been run. */
export async function getCoaching(userId: string, lesson: PublicLesson): Promise<Coaching | null> {
  if (!isSupabaseConfigured() || !lesson.sections.some((section) => section.blocks.some((block) => coachBlock(block)))) return null;
  const { data, error } = await invitations().select(COLUMNS).eq("site", site.id).eq("student_id", userId).eq("subject", lesson.subject).eq("lesson_id", lesson.id).order("created_at", { ascending: false });
  if (error) {
    // The lesson itself must stay readable.
    if (!missingTable(error)) console.error(`[live coach] list failed: ${error.message}`);
    return null;
  }
  const open = mailRule(process.env) !== "off";
  if (!open && data.length === 0) return null;
  const consent = await getAccountConsent(userId).catch(() => null);
  if (!consent) return null;
  const blocks: Coaching["blocks"] = {};
  for (const row of data as Row[]) {
    // A reply stays visible even if a later request came to nothing.
    const state = currentState(row);
    const shown = blocks[row.block_id];
    if (shown && (shown.reply || isOpen(shown.state) || state !== "answered")) continue;
    blocks[row.block_id] = {
      id: row.id, coachName: row.coach_name, coachEmail: row.coach_email, state, sentAt: row.sent_at,
      reply: row.outcome && row.answered_at ? { outcome: row.outcome, notes: row.notes ?? "", listenAgain: row.listen_again, at: row.answered_at } : null,
    };
  }
  const account = consent.status === "adult" ? "adult" : consent.status === "none" ? "ask" : consent.status === "withdrawn" ? "closed" : "parent";
  return { open, account, blocks };
}

export type InviteInput = { subject: string; lessonId: string; version: number; blockId: string; studentName: unknown; coachName: unknown; coachEmail: unknown; knowsTopic: boolean; adult: boolean };

/** The caller must already be checked as a student. ownEmails are the addresses of the student's own account. */
export async function inviteCoach(userId: string, ownEmails: string[], input: InviteInput): Promise<"sent" | "waiting_parent"> {
  const rule = mailRule(process.env);
  if (rule === "off") throw new CoachError("Live Coach emails are switched off at the moment.");
  const studentName = readName(input.studentName);
  const coachName = readName(input.coachName);
  if (!studentName) throw new CoachError("Type your first name, using letters only.");
  if (!coachName) throw new CoachError("Type your coach’s name, using letters only.");
  const email = readEmail(input.coachEmail);
  if (!email) throw new CoachError("Type your coach’s email address, such as name@example.com.");

  const { data: draft, error: draftError } = await createServiceClient().from("lesson_drafts").select("id").eq("site", site.id).eq("kind", "lesson").eq("subject", input.subject).eq("content_id", input.lessonId).eq("version", input.version).maybeSingle();
  if (draftError) fail("draft lookup", draftError);
  if (!draft) throw new CoachError("This lesson was updated. Reload the page, then try again.");
  const activity = await loadActivity(draft.id, input.blockId);

  let consent = await getAccountConsent(userId);
  if (consent.status === "none") {
    if (!input.adult) throw new CoachError("Tick the box to say that you are 18 or older. If you’re not, ask your teacher to add your parent or guardian first.");
    await recordAgreement(userId, { event: "adult" });
    consent = await getAccountConsent(userId);
  }
  const { guardian } = consent;
  const coachKey = addressKey(email);
  const parentKey = guardian ? addressKey(guardian.email) : null;
  // A child may sign in with the parent's address, and that parent can be the coach.
  if (coachKey !== parentKey && ownEmails.some((own) => addressKey(own) === coachKey)) throw new CoachError("That is your own email address. A Live Coach is someone else.");
  // A list of test addresses covers everyone who would be written to.
  if (!mayEmail(rule, email) || (guardian && coachKey !== parentKey && !mayEmail(rule, guardian.email))) throw new CoachError("Live Coach emails are still being tested, so this address can’t be used yet.");

  const { data, error } = await invitations().insert({
    site: site.id, student_id: userId, draft_id: draft.id, subject: input.subject, lesson_id: input.lessonId, block_id: input.blockId,
    student_name: studentName, coach_name: coachName, coach_email: email, coach_key: coachKey, knows_topic: input.knowsTopic, parent_key: parentKey,
  }).select(COLUMNS).single();
  if (error) fail("invitation", error);
  const row = data as Row;
  if (row.state !== "waiting_parent" || !guardian) {
    if (!(await sendToCoach(row, activity))) throw new CoachError("The email could not be sent. Check the address, then try again.");
    return "sent";
  }
  const { token, hash } = newLink();
  await move(row.id, ["waiting_parent"], { parent_token_hash: hash });
  const sent = await sendEmail({ to: guardian.email, id: `coach-parent/${row.id}`, stopToken: token, email: parentEmail(mailSite(), { parentName: guardian.name, studentName, coachName, coachEmail: email, activity, token }) });
  if (!sent) {
    await move(row.id, ["waiting_parent"], { state: "failed" });
    throw new CoachError("We could not email your parent or guardian, so nothing was sent. Please try again later.");
  }
  return "waiting_parent";
}

export const mailSite = () => ({ name: site.name, url: site.url, colors: site.mail.colors });

/** For a row in state "sending". The link is saved before the email leaves, so it works as soon as it arrives. */
async function sendToCoach(row: Row, activity: Activity): Promise<boolean> {
  if (!row.coach_email || (await isStopped(row.coach_key))) {
    await move(row.id, ["sending"], { state: "stopped" });
    return false;
  }
  const { token, hash } = newLink();
  if (!(await move(row.id, ["sending"], { coach_token_hash: hash }))) return false;
  const sent = await sendEmail({ to: row.coach_email, id: `coach-invitation/${row.id}`, stopToken: token, email: coachEmail(mailSite(), { studentName: row.student_name, coachName: row.coach_name, knowsTopic: row.knows_topic, activity, token }) });
  if (!sent) {
    await move(row.id, ["sending"], { state: "failed" });
    return false;
  }
  const sentAt = new Date().toISOString();
  // An email that left always counts as sent to this person, even if the student cancelled or the coach replied meanwhile.
  if (!(await move(row.id, ["sending"], { state: "sent", sent_at: sentAt }))) {
    const { error } = await invitations().update({ sent_at: sentAt }).eq("id", row.id);
    if (error) fail("sent date", error);
  }
  return true;
}

/** Closes the student's own request. A link that was already emailed stops working. */
export async function cancelInvitation(userId: string, id: string) {
  const { error } = await invitations().update({ state: "cancelled" }).eq("id", id).eq("student_id", userId).in("state", OPEN);
  if (error) fail("cancel", error);
}

/** When an account closes, every open request and link closes with it. */
export async function closeInvitations(userId: string) {
  if (!isSupabaseConfigured()) return;
  const { error } = await invitations().update({ state: "cancelled" }).eq("site", site.id).eq("student_id", userId).in("state", OPEN);
  if (error && !missingTable(error)) fail("close", error);
}

// People with a private link --------------------------------------------------

async function byLink(column: "coach_token_hash" | "parent_token_hash", token: string): Promise<Row | null> {
  const hash = linkHash(token);
  if (!hash || !isSupabaseConfigured()) return null;
  const { data, error } = await invitations().select(COLUMNS).eq("site", site.id).eq(column, hash).maybeSingle();
  if (error) {
    if (missingTable(error)) return null;
    fail("link lookup", error);
  }
  return data ? { ...(data as Row), state: currentState(data as Row) } : null;
}

export type CoachView = { state: InvitationState; studentName: string; coachName: string; knowsTopic: boolean; activity: Activity | null };

/** What the coach's page shows. Once the link is closed, that is only the names and why. */
export async function coachView(token: string): Promise<CoachView | null> {
  const row = await byLink("coach_token_hash", token);
  if (!row) return null;
  // The email can be opened a moment before the row says "sent".
  const state = row.state === "sending" ? "sent" : row.state;
  return { state, studentName: row.student_name, coachName: row.coach_name, knowsTopic: row.knows_topic, activity: state === "sent" ? await loadActivity(row.draft_id, row.block_id) : null };
}

export async function saveReply(token: string, reply: CoachReply) {
  const row = await byLink("coach_token_hash", token);
  const saved = row && isOpen(row.state) && (await move(row.id, ["sending", "sent"], {
    state: "answered", answered_at: new Date().toISOString(), outcome: reply.outcome, notes: reply.notes || null,
    listen_again: reply.listenAgain, future_lessons: reply.futureLessons, course_news: reply.courseNews,
  }));
  if (!saved) throw new CoachError("This link has closed, so your reply was not saved. Reload the page to see why.");
}

export async function declineInvitation(token: string) {
  const row = await byLink("coach_token_hash", token);
  if (!row || !(await move(row.id, ["sending", "sent"], { state: "declined" }))) throw new CoachError("This link has already closed.");
}

export type ParentView = { state: InvitationState; approved: boolean; studentName: string; coachName: string; coachEmail: string | null; knowsTopic: boolean; activity: Activity };

export async function parentView(token: string): Promise<ParentView | null> {
  const row = await byLink("parent_token_hash", token);
  if (!row) return null;
  return { state: row.state, approved: await approvalStands(row), studentName: row.student_name, coachName: row.coach_name, coachEmail: row.coach_email, knowsTopic: row.knows_topic, activity: await loadActivity(row.draft_id, row.block_id) };
}

const samePair = (row: Row) => ({ site: site.id, student_id: row.student_id, coach_key: row.coach_key, parent_key: row.parent_key });

async function approvalStands(row: Row): Promise<boolean> {
  const { data, error } = await invitations().select("id").match(samePair(row)).not("approved_at", "is", null).is("approval_withdrawn_at", null).limit(1);
  if (error) fail("approval lookup", error);
  return data.length > 0;
}

export async function approveCoach(token: string) {
  const row = await byLink("parent_token_hash", token);
  if (!row || row.state !== "waiting_parent") throw new CoachError("This request has already closed. Reload the page to see why.");
  // The account may have closed, or its agreement changed, since the question was sent.
  const [consent, user] = await Promise.all([getAccountConsent(row.student_id), (await clerkClient()).users.getUser(row.student_id).catch(() => null)]);
  if (parseRole(user?.publicMetadata) !== "learner" || !consent.guardian || consent.status === "withdrawn" || addressKey(consent.guardian.email) !== row.parent_key) {
    throw new CoachError("This student’s account has changed, so this request can’t be approved any more.");
  }
  const activity = await loadActivity(row.draft_id, row.block_id);
  if (!(await move(row.id, ["waiting_parent"], { state: "sending", approved_at: new Date().toISOString() }))) throw new CoachError("This request has already closed. Reload the page to see why.");
  if (!(await sendToCoach({ ...row, state: "sending" }, activity))) {
    throw new CoachError(`Your approval is saved, but the email to ${row.coach_name} could not be sent. ${row.student_name} can ask again.`);
  }
}

export async function refuseCoach(token: string) {
  const row = await byLink("parent_token_hash", token);
  if (!row || !(await move(row.id, ["waiting_parent"], { state: "refused" }))) throw new CoachError("This request has already closed. Reload the page to see why.");
}

/** Takes an approval back for this coach: open links close, and the coach needs a new approval before any other email. */
export async function withdrawApproval(token: string) {
  const row = await byLink("parent_token_hash", token);
  if (!row) throw new CoachError("This link does not work.");
  const { error } = await invitations().update({ approval_withdrawn_at: new Date().toISOString() }).match(samePair(row));
  if (error) fail("approval withdrawal", error);
  const { error: closing } = await invitations().update({ state: "refused" }).match(samePair(row)).in("state", OPEN);
  if (closing) fail("approval withdrawal", closing);
}

/** The address behind a "don't email me again" link. Works for good, whatever happened to the invitation. */
async function stopKey(token: string): Promise<string | null> {
  const coach = await byLink("coach_token_hash", token);
  if (coach) return coach.coach_key;
  return (await byLink("parent_token_hash", token))?.parent_key ?? null;
}

export async function stopView(token: string): Promise<{ stopped: boolean } | null> {
  const key = await stopKey(token);
  return key ? { stopped: await isStopped(key) } : null;
}

/** Records the stop first, so nothing new can start, then closes what is open and removes the address. */
export async function stopEmails(token: string): Promise<boolean> {
  const key = await stopKey(token);
  if (!key) return false;
  const { error } = await createServiceClient().from("coach_stops").upsert({ site: site.id, address_key: key }, { onConflict: "site,address_key", ignoreDuplicates: true });
  if (error) fail("stop", error);
  const changes = await Promise.all([
    invitations().update({ state: "stopped" }).eq("site", site.id).eq("coach_key", key).in("state", OPEN),
    invitations().update({ state: "refused" }).eq("site", site.id).eq("parent_key", key).eq("state", "waiting_parent"),
    invitations().update({ coach_email: null, listen_again: false, future_lessons: false, course_news: false }).eq("site", site.id).eq("coach_key", key),
  ]);
  for (const change of changes) if (change.error) fail("stop clean-up", change.error);
  return true;
}

// Staff -----------------------------------------------------------------------

export type StaffInvitation = OwnInvitation & { studentId: string; studentName: string; lessonTitle: string; topic: string; createdAt: string };

/** Requests and replies of the students this reviewer may review. */
export async function listForReviewer(reviewerId: string): Promise<StaffInvitation[]> {
  const students = await reviewableLearners(reviewerId);
  if (students.length === 0) return [];
  const { data, error } = await invitations().select(COLUMNS).eq("site", site.id).in("student_id", students).order("created_at", { ascending: false }).limit(200);
  if (error) {
    if (missingTable(error)) throw new CoachError("Live Coaches need database script 0017, which has not been run yet.");
    fail("staff list", error);
  }
  const rows = data as Row[];
  const keys = [...new Map(rows.map((row) => [`${row.draft_id}/${row.block_id}`, row])).entries()];
  const activities = new Map(await Promise.all(keys.map(async ([key, row]) => [key, await loadActivity(row.draft_id, row.block_id).catch(() => null)] as const)));
  return rows.map((row) => {
    const activity = activities.get(`${row.draft_id}/${row.block_id}`);
    return {
      id: row.id, studentId: row.student_id, studentName: row.student_name, coachName: row.coach_name, coachEmail: row.coach_email, state: currentState(row), sentAt: row.sent_at, createdAt: row.created_at,
      lessonTitle: activity?.lessonTitle ?? row.lesson_id, topic: activity ? topicOf(activity.block) : row.block_id,
      reply: row.outcome && row.answered_at ? { outcome: row.outcome, notes: row.notes ?? "", listenAgain: row.listen_again, at: row.answered_at } : null,
    };
  });
}

/** Coaches who ticked "tell me about courses". The caller must already be checked as an Administrator. */
export async function listCourseNews(): Promise<{ name: string; email: string }[]> {
  const { data, error } = await invitations().select("coach_name, coach_email, coach_key").eq("site", site.id).eq("course_news", true).not("coach_email", "is", null).order("answered_at", { ascending: false });
  if (missingTable(error)) return []; // listForReviewer explains it
  if (error) fail("course news list", error);
  return [...new Map((data as Row[]).map((row) => [row.coach_key, { name: row.coach_name, email: row.coach_email ?? "" }])).values()];
}

export { CoachError, ConsentError };
