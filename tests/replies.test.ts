import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { courseContent } from "../src/content/course.ts";
import { validateCourse } from "../src/content/validate.ts";
import { latestAttempts, questionProgress, reviewQueueItems } from "../src/lib/attempts/progress.ts";
import { buildExportMarkdown, type ExportAttempt, type ExportReply } from "../src/lib/export/markdown.ts";
import {
  MAX_REPLY_CHARS,
  buildThreadView,
  canAccessThread,
  nextReadMarker,
  replySender,
  unreadByQuestion,
  unreadReplies,
  validateReply,
  type Reply,
} from "../src/lib/replies/logic.ts";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const LAUREN = "user_lauren";
const DAVID = "user_david";
const lauren = { userId: LAUREN, role: "learner" as const };
const david = { userId: DAVID, role: "reviewer" as const };

let n = 0;
const reply = (sender: "learner" | "reviewer", createdAt: string, body = "Hello", questionId = "intro-q9"): Reply => ({
  id: `r${++n}`,
  learnerId: LAUREN,
  questionId,
  senderId: sender === "learner" ? LAUREN : DAVID,
  senderRole: sender,
  body,
  attemptId: null,
  createdAt,
});

// Validation ---------------------------------------------------------------

test("replies: empty and whitespace-only replies are refused with a clear message", () => {
  for (const raw of ["", "   ", "\n\n", undefined, null, 42]) {
    const result = validateReply(raw);
    assert.equal(result.ok, false);
    assert.equal(result.ok ? "" : result.message, "Write a reply before sending.");
  }
});

test("replies: very long replies are refused and the message gives the limit and the length", () => {
  const result = validateReply("a".repeat(MAX_REPLY_CHARS + 1));
  assert.equal(result.ok, false);
  assert.match(result.ok ? "" : result.message, /limited to 4,000 characters\. Yours has 4,001\./);
  assert.equal(validateReply("a".repeat(MAX_REPLY_CHARS)).ok, true);
});

test("replies: line breaks are kept, Windows line endings normalised, outer space trimmed", () => {
  assert.deepEqual(validateReply("  First line.\r\n\r\nSecond line.  "), { ok: true, body: "First line.\n\nSecond line." });
});

// Permissions and attribution ----------------------------------------------

test("replies: only the learner and her assigned, consented reviewer can read or write her thread", () => {
  assert.equal(canAccessThread(lauren, LAUREN, []), true);
  assert.equal(canAccessThread(lauren, "user_other_learner", []), false); // another learner's thread
  assert.equal(canAccessThread(david, LAUREN, [LAUREN]), true);
  assert.equal(canAccessThread(david, "user_other_learner", [LAUREN]), false); // not assigned
  assert.equal(canAccessThread(david, LAUREN, []), false); // consent withdrawn or not assigned
  assert.equal(canAccessThread({ userId: "user_x", role: null }, LAUREN, [LAUREN]), false); // no role
  assert.equal(canAccessThread({ userId: LAUREN, role: "reviewer" }, LAUREN, [LAUREN]), false); // reviewer cannot write as the learner
  assert.equal(canAccessThread(lauren, "", []), false);
});

test("replies: the sender is always the signed-in person, never a value from the browser", () => {
  assert.deepEqual(replySender(lauren), { senderId: LAUREN, senderRole: "learner" });
  assert.deepEqual(replySender(david), { senderId: DAVID, senderRole: "reviewer" });
  assert.equal(replySender({ userId: "user_x", role: null }), null);

  const action = source("../src/app/study/reply-actions.ts");
  assert.doesNotMatch(action, /formData\.get\("(sender|senderId|senderRole|role|createdAt)"\)/);
  assert.match(action, /viewer\.role === "learner" \? viewer\.userId :/); // a learner always writes in her own thread
  const store = source("../src/lib/replies/store.ts");
  assert.match(store, /sender_clerk_user_id: sender\.senderId/);
  assert.match(store, /await assertAccess\(viewer, input\.learnerId\)/);
  assert.match(store, /export async function loadThreads[\s\S]*?await assertAccess\(viewer, learnerId\)/);
  assert.match(store, /export async function markThreadRead[\s\S]*?await assertAccess\(viewer, learnerId\)/);
});

test("replies: the database also blocks other users, misattribution, edits and deletes (migration 0007)", () => {
  const sql = source("../supabase/migrations/0007_answer_replies.sql");
  assert.match(sql, /alter table public\.answer_replies enable row level security/);
  assert.match(sql, /alter table public\.reply_reads enable row level security/);
  assert.match(sql, /revoke all on public\.answer_replies from anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i); // no browser access at all
  assert.match(sql, /sender_role = 'learner' and sender_clerk_user_id = learner_clerk_user_id/);
  assert.match(sql, /reviewer is not assigned to this learner/);
  assert.match(sql, /learner has not consented to reviewer access/);
  assert.match(sql, /attempt does not belong to this thread/);
  assert.match(sql, /before update or delete on public\.answer_replies[\s\S]*prevent_history_change/);
  assert.match(sql, /char_length\(btrim\(body\)\) between 1 and 4000/);
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate|alter table public\.(question_attempts|human_reviews|answer_drafts))/i); // non-destructive
});

// A reply is not an answer ---------------------------------------------------

test("replies: sending a reply cannot create an attempt or touch reviews, drafts, queue or progress", () => {
  const store = source("../src/lib/replies/store.ts");
  const tables = new Set([...store.matchAll(/\.from\("([a-z_]+)"\)/g)].map((match) => match[1]));
  assert.deepEqual([...tables].sort(), ["answer_replies", "question_attempts", "reply_reads"]);
  // question_attempts is only read, to check the attempt belongs to this learner and question.
  assert.doesNotMatch(store, /from\("question_attempts"\)\s*\.(insert|update|upsert|delete)/);
  assert.doesNotMatch(store, /human_reviews|answer_drafts|ai_feedback/);
  const action = source("../src/app/study/reply-actions.ts");
  assert.doesNotMatch(action, /submitAttempt|saveDraft|addHumanReview/);
  // Progress, queue and review status are computed only from attempts and reviews.
  for (const file of ["../src/lib/attempts/progress.ts", "../src/lib/attempts/review-status.ts", "../src/lib/attempts/learner-progress.ts"]) {
    assert.doesNotMatch(source(file), /replies|answer_replies/, file);
  }
  // The sidebar reads unread messages separately; its queue and feedback counts still come only from attempts.
  const nav = source("../src/components/nav/nav-data.tsx");
  assert.match(nav, /pending = await reviewQueue\(userId\)\s*\.then\(\(attempts\) => reviewQueueItems\(attempts\.filter\(\(attempt\) => !isPlacementQuestionId\(attempt\.questionId\)\)\)\.filter\(\(item\) => item\.pending\)\.length\)/);
});

const attempt = (questionId: string, attemptNumber: number, outcome: "clear" | "developing" | "revisit" | "not_assessed" | "reflection_noted" | null) => ({
  id: `${questionId}-${attemptNumber}`,
  learnerId: LAUREN,
  questionId,
  attemptNumber,
  submittedAt: `2026-11-2${attemptNumber}T10:00:00Z`,
  humanReviews: outcome ? [{ id: `rev-${questionId}`, reviewerId: DAVID, outcome, comments: "Does that make sense?", reviewedAt: `2026-11-2${attemptNumber}T12:00:00Z` }] : [],
});

test("replies: available at every review status, including after Clear, without changing status or counts", () => {
  const outcomes = ["clear", "developing", "revisit", "not_assessed", "reflection_noted", null] as const;
  const questions = outcomes.map((_, index) => ({ id: `intro-q${index + 1}`, number: index + 1, title: `Q${index + 1}`, isReflection: false }));
  const attempts = outcomes.map((outcome, index) => attempt(`intro-q${index + 1}`, 1, outcome));
  const before = { queue: reviewQueueItems(attempts), progress: questionProgress(questions, attempts as never, new Set(["intro-q7"])) };

  // A thread on every question, in both directions, including a question still in progress (q7, draft only).
  const replies = [...questions.map((question) => question.id), "intro-q7"].flatMap((questionId, index) => [
    reply("learner", `2026-11-29T0${index}:00:00Z`, "Yes, I completely understand what you meant !!", questionId),
    reply("reviewer", `2026-11-29T0${index}:30:00Z`, "Great!", questionId),
  ]);
  for (const questionId of new Set(replies.map((r) => r.questionId))) {
    assert.equal(canAccessThread(lauren, LAUREN, []), true, questionId);
    assert.equal(canAccessThread(david, LAUREN, [LAUREN]), true, questionId);
  }
  assert.equal(replies.length, 14);

  // Queue and progress take only attempts: the same attempts give the same results whatever replies exist.
  const after = { queue: reviewQueueItems(attempts), progress: questionProgress(questions, attempts as never, new Set(["intro-q7"])) };
  assert.deepEqual(after, before);
  assert.equal(after.queue.filter((item) => item.pending).length, 1); // only the unreviewed question
  assert.equal(latestAttempts(attempts as never).length, 6); // no attempt was added
});

// Both directions and unread indicators ------------------------------------

test("replies: both directions in time order, with sender name and date/time", () => {
  const thread = [
    reply("reviewer", "2026-11-29T09:00:00Z", "Does that distinction make sense?"),
    reply("learner", "2026-11-29T08:00:00Z", "I have a question about part C."),
    reply("learner", "2026-11-29T10:00:00Z", "Yes, I completely understand what you meant !!"),
  ];
  const names = new Map([[DAVID, "David"], [LAUREN, "Lauren"]]);
  const forLauren = buildThreadView(thread, LAUREN, undefined, names, new Map());
  assert.deepEqual(forLauren.items.map((item) => item.senderLabel), ["You", "David", "You"]);
  assert.match(forLauren.items[0].sentAt, /29 Nov 2026, 16:00/); // Kuala Lumpur time
  const forDavid = buildThreadView(thread, DAVID, undefined, names, new Map());
  assert.deepEqual(forDavid.items.map((item) => item.senderLabel), ["Lauren", "You", "Lauren"]);
  assert.equal(forDavid.latestAt, "2026-11-29T10:00:00Z");
});

test("replies: each person sees an unread indicator only for the other person's replies, cleared once opened", () => {
  const thread = [reply("learner", "2026-11-29T08:00:00Z"), reply("reviewer", "2026-11-29T09:00:00Z"), reply("learner", "2026-11-29T10:00:00Z")];
  assert.equal(unreadReplies(thread, LAUREN, undefined).length, 1); // David's reply
  assert.equal(unreadReplies(thread, DAVID, undefined).length, 2); // Lauren's two replies
  // Opening the thread records the latest reply time; nothing is unread afterwards.
  const marker = nextReadMarker(undefined, "2026-11-29T10:00:00Z", Date.parse("2026-11-29T11:00:00Z"))!;
  assert.equal(unreadReplies(thread, DAVID, marker).length, 0);
  // A new reply after opening shows again.
  const later = [...thread, reply("learner", "2026-11-29T12:00:00Z")];
  assert.equal(unreadReplies(later, DAVID, marker).length, 1);
  // Own replies never count, so sending does not mark your own thread unread.
  assert.equal(unreadReplies([reply("reviewer", "2026-11-30T00:00:00Z")], DAVID, undefined).length, 0);
});

test("replies: read markers only move forward and never past now", () => {
  const now = Date.parse("2026-11-29T11:00:00Z");
  assert.equal(nextReadMarker("2026-11-29T10:00:00Z", "2026-11-29T09:00:00Z", now), null); // an older page cannot un-read
  assert.equal(nextReadMarker(undefined, "2030-01-01T00:00:00Z", now), "2026-11-29T11:00:00.000Z");
  assert.equal(nextReadMarker(undefined, "not a date", now), null);
  // Microsecond database timestamps compare correctly.
  const marker = nextReadMarker(undefined, "2026-11-29T10:00:00.15878+00:00", now)!;
  assert.equal(unreadReplies([reply("learner", "2026-11-29T10:00:00.15878+00:00")], DAVID, marker).length, 0);
});

test("replies: unread counts are per question and separate from the review queue", () => {
  const replies = [reply("reviewer", "2026-11-29T09:00:00Z", "a", "intro-q1"), reply("reviewer", "2026-11-29T09:05:00Z", "b", "intro-q1"), reply("reviewer", "2026-11-29T09:00:00Z", "c", "intro-q9")];
  const counts = unreadByQuestion(replies, LAUREN, new Map([["intro-q9", "2026-11-29T09:30:00Z"]]));
  assert.deepEqual([...counts], [["intro-q1", 2]]);
  const queue = source("../src/app/study/review/page.tsx");
  assert.match(queue, /Awaiting review \(\{awaiting\.length\}\)/); // queue count still from queue items only
});

// Safe rendering and privacy -----------------------------------------------

test("replies: rendered as escaped text with line breaks kept", () => {
  const component = source("../src/components/replies/reply-thread.tsx");
  assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
  assert.match(component, /whitespace-pre-wrap break-words">\{item\.body\}/);
  const body = "<script>alert(1)</script>\nSecond line";
  const view = buildThreadView([reply("learner", "2026-11-29T08:00:00Z", body)], DAVID, undefined, new Map(), new Map());
  assert.equal(view.items[0].body, body); // stored and passed on unchanged; React escapes it on screen
});

test("replies: the learner's thread carries only reply fields and never marking guidance", () => {
  const view = buildThreadView([reply("reviewer", "2026-11-29T08:00:00Z")], LAUREN, undefined, new Map([[DAVID, "David"]]), new Map());
  assert.deepEqual(Object.keys(view.items[0]).sort(), ["attemptNumber", "body", "id", "isNew", "mine", "senderLabel", "sentAt"]);
  for (const file of [
    "../src/components/replies/reply-thread.tsx",
    "../src/lib/replies/logic.ts",
    "../src/lib/replies/store.ts",
    "../src/app/study/reply-actions.ts",
    "../src/app/study/units/[unitId]/assessment/page.tsx",
  ]) {
    assert.doesNotMatch(source(file), /tutor-guide|getMarkingGuidance|introduction-tutor-guide/, file);
  }
});

// Export ---------------------------------------------------------------------

const { course } = validateCourse(courseContent);
const unit = course.units[0];
const exportAttempts: ExportAttempt[] = [
  {
    id: "a1", questionId: "intro-q9", attemptNumber: 1, submittedAt: "2026-11-28T16:24:00Z",
    answer: { text: "", parts: { a: "Group C", b: "7 and 3", c: "Not really." } }, assistance: "I", unclearWords: "",
    reviews: [{ id: "rv1", reviewerName: "David", outcome: "clear", comments: "Does that distinction make sense?", reviewedAt: "2026-11-28T17:30:00Z" }],
    images: [],
  },
];
const exportReplies = new Map<string, ExportReply[]>([
  ["intro-q9", [
    { senderLabel: "Lauren", sentAt: "2026-11-29T16:11:00Z", body: "Yes, I completely understand what you meant !!\nThank you.", attemptNumber: 1 },
    { senderLabel: "David (reviewer)", sentAt: "2026-11-29T17:27:00Z", body: "Great!", attemptNumber: null },
  ]],
]);
const exportBase = { unit, learnerLabel: "Lauren", attempts: exportAttempts, exportedAt: new Date("2026-12-01T00:00:00Z"), timeZone: "Asia/Kuala_Lumpur", imagesIncluded: false };

test("export: reply threads appear with their question, after the answer and review, clearly labelled", () => {
  const markdown = buildExportMarkdown({ ...exportBase, replies: exportReplies });
  const q9 = markdown.slice(markdown.indexOf("## Question 9:"), markdown.indexOf("## Question 10:"));
  const heading = "### Reply thread — conversation only, not part of the submitted answer or its review";
  assert.ok(q9.includes(heading));
  assert.ok(q9.indexOf("Answer:") < q9.indexOf("Review outcome: Correct"));
  assert.ok(q9.indexOf("Review outcome: Correct") < q9.indexOf(heading)); // separate from and after answer and review
  assert.match(q9, /- Lauren, 30 Nov 2026, 00:11 \(about attempt 1\):\n\n> Yes, I completely understand what you meant !!\n> Thank you\./);
  assert.match(q9, /- David \(reviewer\), 30 Nov 2026, 01:27:\n\n> Great!/);
  assert.match(markdown, /- Reply threads included: yes/);
  // Only Q9 has a thread.
  assert.equal(markdown.split(heading).length - 1, 1);
  assert.doesNotMatch(markdown, /user_|r\d+\b|rv1/); // no identifiers
});

test("export: without reply data the report says so and shows no thread", () => {
  const markdown = buildExportMarkdown(exportBase);
  assert.doesNotMatch(markdown, /### Reply thread/);
  assert.match(markdown, /- Reply threads included: no \(not available\)/);
});

test("export: the export never marks replies as read or changes them", () => {
  const route = source("../src/app/api/review/export/route.ts");
  assert.doesNotMatch(route, /markThreadRead|sendReply/);
  assert.match(route, /loadThreads\(/);
});

// New items are clearly labelled (2026-12-02) --------------------------------------------

test("new items: each new message is marked and stays marked for the visit; threads with new messages open by themselves", () => {
  const thread = [reply("learner", "2026-12-02T08:00:00Z"), reply("reviewer", "2026-12-02T09:00:00Z"), reply("reviewer", "2026-12-02T10:00:00Z")];
  const view = buildThreadView(thread, LAUREN, "2026-12-02T09:30:00Z", new Map(), new Map());
  assert.deepEqual(view.items.map((item) => item.isNew), [false, false, true]); // only David's message after she last read
  assert.equal(view.unread, 1);
  const component = source("../src/components/replies/reply-thread.tsx");
  assert.match(component, /useState\(\(\) => new Set\(props\.view\.items\.filter\(\(item\) => item\.isNew\)/); // kept after it is marked read
  assert.match(component, /<NewLabel>New message<\/NewLabel>/);
  assert.match(component, /useState\(props\.view\.unread > 0\)/);
});

test("new items: one shared red 'New' label (text, not colour alone) on messages, feedback, results and answers", () => {
  const label = source("../src/components/new-label.tsx");
  assert.match(label, /bg-red-600/);
  const uses: [string, RegExp][] = [
    ["../src/components/attempts/attempt-history.tsx", /<NewLabel>New feedback<\/NewLabel>/],
    ["../src/app/study/units/[unitId]/assessment/page.tsx", /<NewLabel>New feedback<\/NewLabel>/],
    ["../src/app/study/progress/page.tsx", /<NewLabel>New feedback<\/NewLabel>/],
    ["../src/components/attempts/progress-table.tsx", /<NewLabel>New feedback<\/NewLabel>/],
    ["../src/app/study/placement/page.tsx", /<NewLabel>New result<\/NewLabel>/],
    ["../src/app/study/review/page.tsx", /"New answer"/],
    ["../src/app/study/review/page.tsx", /Revised answer · attempt/],
    ["../src/app/study/review/placement/page.tsx", /"New answer"/],
    ["../src/app/study/review/[attemptId]/page.tsx", /New answer — not reviewed yet/],
    ["../src/components/placement/placement-attempt-review.tsx", /New answer — not reviewed yet/],
  ];
  for (const [file, pattern] of uses) assert.match(source(file), pattern, file);
  // The queue's "new answer" label uses the existing pending rule; counts and queue logic are unchanged.
  assert.match(source("../src/app/study/review/page.tsx"), /\{pending \? <NewLabel>/);
  assert.match(source("../src/app/study/review/page.tsx"), /Awaiting review \(\{awaiting\.length\}\)/);
});
