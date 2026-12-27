import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mailRule } from "../src/lib/coaching/rules.ts";
import { itemsFor, notificationEmail } from "../src/lib/notifications/email.ts";
import { KINDS, kindsFor, readChoices, type Waiting } from "../src/lib/notifications/rules.ts";
import { site } from "../src/site/site.ts";

/** Email notifications (2026-12-27): they say that something is waiting, and only to people who were told and may see it. */

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/0019_notifications.sql");
const mail = { name: site.name, url: site.url, colors: site.mail.colors };
const nothing: Waiting = { messages: 0, grading: 0, results: 0, test_results: 0, chapters: 0, coach_replies: [], lessons: [], sign_ups: [] };
const make = (role: "student" | "administrator", waiting: Partial<Waiting>) => notificationEmail(mail, { role, waiting: { ...nothing, ...waiting }, token: "TOKEN" });

test("notifications: the switch is separate from the Live Coach emails, and both send only from the live site", () => {
  const live = { VERCEL_ENV: "production", RESEND_API_KEY: "key" };
  assert.equal(mailRule({ ...live, LIVE_COACH_EMAILS: "on" }, "NOTIFICATION_EMAILS"), "off");
  assert.equal(mailRule({ ...live, NOTIFICATION_EMAILS: "on" }), "off");
  assert.deepEqual(mailRule({ ...live, NOTIFICATION_EMAILS: "a@example.com" }, "NOTIFICATION_EMAILS"), ["a@example.com"]);
  assert.equal(mailRule({ ...live, VERCEL_ENV: "preview", NOTIFICATION_EMAILS: "on" }, "NOTIFICATION_EMAILS"), "off");
});

test("notifications: each role is offered only its own kinds, and a form cannot add others", () => {
  assert.deepEqual(kindsFor("student"), ["messages", "results", "lessons"]);
  assert.ok(!kindsFor("reviewer").includes("sign_ups") && kindsFor("administrator").includes("sign_ups"));
  assert.deepEqual(readChoices("student", new Map([["messages", "on"], ["sign_ups", "on"]])), { messages: true, results: false, lessons: false });
});

test("notifications: one email covers everything, and always has the settings, stop and privacy links", () => {
  assert.equal(make("student", {}), null);
  const one = make("student", { messages: 1 })!;
  assert.equal(one.subject, "You have a new message");
  const many = make("student", { messages: 2, results: 1, lessons: [{ subject: "biology", id: "cells", title: "Cells <b>", revised: true }] })!;
  assert.equal(many.subject, "You have 2 new messages, and more");
  assert.doesNotMatch(many.html, /<b>/);
  for (const body of [many.text, many.html]) for (const path of ["/study/messages", "/study/progress", "/study/lessons/biology/cells", "/study/settings", "/notifications/stop/TOKEN", "/privacy"]) assert.ok(body.includes(site.url + path), path);
});

test("notifications: staff and students are sent to the pages they can open", () => {
  const paths = (role: "student" | "administrator") => itemsFor(role, { ...nothing, messages: 1, coach_replies: [{ subject: "biology", id: "cells" }] }).map((item) => item.path);
  assert.deepEqual(paths("student"), ["/study/messages", "/study/lessons/biology/cells"]);
  assert.deepEqual(paths("administrator"), ["/study/review/replies", "/study/review/coaches"]);
});

test("notifications: the database hands over no answer, message, grade or name", () => {
  const waiting = sql.split("function public.notifications_waiting")[1].split("function public.claim_notification")[0];
  assert.doesNotMatch(waiting, /\b(r\.body|a\.answer|h\.comments|h\.outcome|c\.notes|c\.student_name|c\.coach_name|c\.coach_email|guardian_\w+)\b/);
  for (const kind of KINDS) assert.ok(waiting.includes(`p.${kind}`), `${kind} can be switched off`);
  // A reviewer hears only about students who let them review their work.
  assert.match(waiting, /p\.role <> 'student' and public\.placement_reviewer_may_act/);
});

test("notifications: browser keys can reach neither the tables nor the functions", () => {
  assert.match(sql, /revoke all on public\.notification_people, public\.notification_emails from anon, authenticated;/);
  for (const name of ["notifications_waiting", "claim_notification"]) assert.match(sql, new RegExp(`revoke execute on function public\\.${name}\\([^)]*\\) from public, anon, authenticated;`));
});

test("notifications: the job has no public address, and checks the account before it sends", () => {
  const config = JSON.parse(read("vercel.json"));
  assert.deepEqual(config.functions["src/app/api/notifications/route.ts"].experimentalTriggers, [{ type: "schedule/v1beta" }]);
  assert.equal(config.schedules.notifications.function, "api/notifications");
  const run = read("src/lib/notifications/run.ts");
  for (const check of ["accountRole(user.publicMetadata) !== row.role", "!mayEmail(rule, to)", "isStopped(addressKey(to))", '"claim_notification"']) {
    assert.ok(run.indexOf(check) > 0 && run.indexOf(check) < run.indexOf("await sendEmail("), check);
  }
});

test("notifications: opening the stop link changes nothing", () => {
  assert.doesNotMatch(read("src/app/notifications/stop/[token]/page.tsx"), /await stopNotifications/);
  assert.doesNotMatch(read("src/app/notifications/stop/[token]/one-click/route.ts").split("export async function GET")[1], /stopNotifications/);
});
