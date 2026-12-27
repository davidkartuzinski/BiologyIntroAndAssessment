import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { MAX_NOTES_LENGTH } from "../src/components/coaching/limits.ts";
import { hasLiveCoach, PATTERN_SLUGS, TEACHING_PATTERNS, teachingPatternBlockSchema } from "../src/content/teaching-patterns/schema.ts";
import { coachEmail, deliveryTestEmail, parentEmail, type Activity, type CoachBlock } from "../src/lib/coaching/email.ts";
import { addressKey, currentState, linkHash, mailRule, MAX_NOTES, mayEmail, newLink, parseReply, readEmail, readName, refusal } from "../src/lib/coaching/rules.ts";
import { site } from "../src/site/site.ts";

/** Live Coach emails (2026-12-27): the site must never become a way to send unwanted email. */

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const LIVE = { VERCEL_ENV: "production", RESEND_API_KEY: "key" };
const mail = { name: site.name, url: site.url, colors: site.mail.colors };
const guidance = { blockId: "block", simpleExplanation: ["Simple <b>words</b>"], expertExplanation: ["Expert words"], listenFor: ["They say why"] };
const activity = (pattern: "explain-it-to-someone" | "perform-and-report", withGuidance = true): Activity => ({
  lessonTitle: "Plants & light",
  block: teachingPatternBlockSchema.parse({ id: "block", type: "teaching-pattern", pattern, props: TEACHING_PATTERNS[pattern].example }) as CoachBlock,
  guidance: withGuidance ? guidance : null,
});

test("live coach: nothing is sent unless the live site has a key and is switched on", () => {
  assert.equal(mailRule({ ...LIVE }), "off");
  assert.equal(mailRule({ ...LIVE, LIVE_COACH_EMAILS: "off" }), "off");
  assert.equal(mailRule({ ...LIVE, LIVE_COACH_EMAILS: "yes please" }), "off");
  assert.equal(mailRule({ ...LIVE, LIVE_COACH_EMAILS: "on" }), "on");
  for (const env of ["preview", "development", undefined]) assert.equal(mailRule({ ...LIVE, VERCEL_ENV: env, LIVE_COACH_EMAILS: "on" }), "off");
  assert.equal(mailRule({ VERCEL_ENV: "production", LIVE_COACH_EMAILS: "on" }), "off");
});

test("live coach: during a test only the listed addresses can be written to", () => {
  const rule = mailRule({ ...LIVE, LIVE_COACH_EMAILS: " A@example.com, b@example.com " });
  assert.ok(mayEmail(rule, "a@EXAMPLE.com") && mayEmail(rule, "b@example.com"));
  assert.ok(!mayEmail(rule, "c@example.com") && !mayEmail("off", "a@example.com"));
});

test("live coach: one plain address, and names that cannot carry a link", () => {
  for (const good of ["a@example.com", " first.last+x@mail.example.co.uk ", "o'neil@example.com"]) assert.equal(readEmail(good), good.trim());
  for (const bad of ["", "a", "a@b", "a@example.com,b@example.com", "a,b@example.com", "A <a@example.com>", "a@example.com\nBcc: b@example.com", "a..b@example.com", "a@-x.com"]) assert.equal(readEmail(bad), null, bad);
  for (const good of ["Lauren", "Anne-Marie O’Neil", "Zoë", "李"]) assert.equal(readName(good), good);
  for (const bad of ["", "www.example.com", "Win £100", "http://x", "a@b", "x".repeat(41), "<b>"]) assert.equal(readName(bad), null, bad);
});

test("live coach: another spelling of an address counts as the same mailbox", () => {
  assert.equal(addressKey("Mum+biology@Example.com"), addressKey("mum@example.com"));
  assert.equal(addressKey("m.u.m@gmail.com"), addressKey("mum@googlemail.com"));
  assert.notEqual(addressKey("m.um@example.com"), addressKey("mum@example.com"));
});

test("live coach: links are long, random and stored only as a hash", () => {
  const { token, hash } = newLink();
  assert.equal(token.length, 43);
  assert.equal(linkHash(token), hash);
  assert.notEqual(newLink().token, token);
  for (const wrong of ["", "short", `${token}x`, `${token.slice(1)}/`]) assert.equal(linkHash(wrong), null);
});

test("live coach: links run out by themselves", () => {
  const now = Date.parse("2027-02-01T00:00:00Z");
  const row = (state: "sent" | "waiting_parent" | "answered", days: number) => ({ state, created_at: new Date(now - days * 86_400_000).toISOString(), sent_at: new Date(now - days * 86_400_000).toISOString() });
  assert.equal(currentState(row("sent", 29), now), "sent");
  assert.equal(currentState(row("sent", 31), now), "expired");
  assert.equal(currentState(row("waiting_parent", 15), now), "expired");
  assert.equal(currentState(row("answered", 300), now), "answered");
});

test("live coach: every refusal in the database has a sentence, and other errors stay hidden", () => {
  const codes = [...read("supabase/migrations/0017_live_coach.sql").matchAll(/'coach:(\w+)'/g)].map((match) => match[1]);
  assert.ok(codes.length >= 12);
  for (const code of codes) assert.ok(refusal(`coach:${code}`), code);
  assert.equal(refusal("duplicate key value"), null);
});

test("live coach: the reply needs a choice, and says yes to more email only when ticked", () => {
  const parse = (values: Record<string, string>) => parseReply(new Map(Object.entries(values)));
  assert.equal(parse({ notes: "Good" }).ok, false);
  assert.equal(parse({ outcome: "fail" }).ok, false);
  assert.equal(parse({ outcome: "understood", notes: "x".repeat(MAX_NOTES + 1) }).ok, false);
  assert.deepEqual(parse({ outcome: "study_more", notes: " Read it again ", futureLessons: "on" }), { ok: true, reply: { outcome: "study_more", notes: "Read it again", listenAgain: false, futureLessons: true, courseNews: false } });
  assert.equal(MAX_NOTES_LENGTH, MAX_NOTES);
});

test("live coach: the email has the right explanation, both links and safe HTML", () => {
  const make = (knowsTopic: boolean, pattern: "explain-it-to-someone" | "perform-and-report" = "explain-it-to-someone") => coachEmail(mail, { studentName: "Lauren", coachName: "Sam", knowsTopic, activity: activity(pattern), token: "TOKEN" });
  const simple = make(false);
  assert.match(simple.text, /Simple <b>words<\/b>/);
  assert.doesNotMatch(simple.text, /Expert words/);
  assert.match(make(true).text, /Expert words/);
  assert.doesNotMatch(simple.html, /<b>words/);
  for (const body of [simple.text, simple.html]) for (const path of ["/coach/reply/TOKEN", "/coach/stop/TOKEN", "/privacy"]) assert.ok(body.includes(site.url + path), path);
  assert.match(simple.text, /no pass or fail/);
  assert.match(make(false, "perform-and-report").text, /STAY SAFE/);
});

test("live coach: a lesson without coach guidance still makes a complete email", () => {
  for (const pattern of PATTERN_SLUGS.filter(hasLiveCoach) as ("explain-it-to-someone" | "perform-and-report")[]) {
    const { text } = coachEmail(mail, { studentName: "Lauren", coachName: "Sam", knowsTopic: false, activity: activity(pattern, false), token: "T" });
    assert.doesNotMatch(text, /undefined|null/);
    assert.match(text, pattern === "perform-and-report" ? /WHAT TO LOOK FOR/ : /WHAT THE EXPLANATION SHOULD COVER/);
  }
});

test("live coach: the parent sees who it is, and that nothing is sent without them", () => {
  const { text } = parentEmail(mail, { parentName: "A Parent", studentName: "Lauren", coachName: "Sam", coachEmail: "sam@example.com", activity: activity("explain-it-to-someone"), token: "T" });
  assert.match(text, /Sam, sam@example\.com/);
  assert.match(text, /We send nothing to Sam unless you approve/);
  assert.ok(text.includes(`${site.url}/coach/approve/T`) && text.includes(`${site.url}/coach/stop/T`));
});

test("live coach: one place sends, it checks the switch first, and only students start it", () => {
  const send = read("src/lib/coaching/send.ts");
  assert.ok(send.indexOf("if (!mayEmail(mailRule(process.env, mail), to)) return false;") < send.indexOf("fetch(ENDPOINT"));
  for (const action of ["inviteCoachAction", "cancelCoachAction"]) assert.match(read("src/app/study/coach-actions.ts").split(`function ${action}`)[1], /^[^\n]*\n {2}const viewer = await getViewer\(\);\n {2}if \(viewer\.role !== "learner"\) return/);
});

test("live coach: opening a link changes nothing, and guidance stays off the student's pages", () => {
  for (const page of ["reply", "approve", "stop"]) assert.doesNotMatch(read(`src/app/coach/${page}/[token]/page.tsx`), /await (saveReply|declineInvitation|approveCoach|refuseCoach|withdrawApproval|stopEmails)/, page);
  const get = read("src/app/coach/stop/[token]/one-click/route.ts").split("export async function GET")[1];
  assert.doesNotMatch(get, /stopEmails/);
  for (const page of ["src/app/study/lessons/[subject]/[id]/page.tsx", "src/components/coaching/live-coach-panel.tsx"]) assert.doesNotMatch(read(page), /guidance|TopicGuide|loadActivity|coachView/, page);
});

test("live coach: the delivery test is for administrators and takes no address", () => {
  assert.match(read("src/app/study/coach-actions.ts"), /function deliveryTestAction\(\)[^\n]*\n {2}const viewer = await getViewer\(\);\n {2}if \(!viewer\.administrator\) return/);
  assert.match(read("src/lib/coaching/store.ts"), /function sendDeliveryTest\(\)[^\n]*\n {2}const addresses = testAddresses\(\);/);
  const { subject, text } = deliveryTestEmail(mail);
  assert.equal(subject, `Test email from ${site.name}`);
  assert.ok(text.includes(site.url));
});
