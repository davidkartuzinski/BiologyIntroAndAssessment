import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { canAccessThread } from "../src/lib/replies/logic.ts";
import {
  buildReviewerLists,
  gradedCounts,
  isNewItem,
  latestMarks,
  learnerQuestionState,
  matchesGradedFilter,
  matchesLearnerFilter,
  parseLearnerFilter,
  parseReviewerView,
  reviewerListOf,
  reviewerViewQuery,
  sortGraded,
  threadReadPoint,
  type ReadMark,
} from "../src/lib/placement/tracking.ts";

/**
 * Placement Test tracking (2026-12-02): To review / Graded / Not answered,
 * Replies, and "new until Mark as read" for reviewer and learner.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

type Q = { id: string; chapter: number; position: number; type: "multiple_choice" | "written" };
const q = (chapter: number, position: number, type: Q["type"] = "written"): Q => ({ id: `pt-ch${String(chapter).padStart(2, "0")}-q${String(position).padStart(2, "0")}`, chapter, position, type });
let next = 0;
const attempt = (question: Q, submittedAt: string, reviews: { outcome: "clear" | "developing" | "revisit" | "not_assessed"; reviewedAt: string }[] = [], answer: { text: string; parts: Record<string, string>; choice?: string } = { text: "x", parts: {} }, attemptNumber = 1) => ({
  id: `00000000-0000-0000-0000-${String(++next).padStart(12, "0")}`,
  questionId: question.id,
  attemptNumber,
  submittedAt,
  answer,
  humanReviews: reviews.map((review, index) => ({ id: `rev-${next}-${index}`, ...review })),
});
const lists = (questions: Q[], attempts: ReturnType<typeof attempt>[], options: { reopenedAt?: Record<number, string>; marks?: ReadMark[]; withdrawn?: string[] } = {}) =>
  buildReviewerLists({
    questions,
    latest: new Map(attempts.map((entry) => [entry.questionId, entry])),
    reopenedAt: (chapter) => options.reopenedAt?.[chapter] ?? null,
    events: new Map((options.withdrawn ?? []).map((id) => [id, [{ event: "withdrawn" as const, changedAt: "2026-12-09T00:00:00Z" }]])),
    marks: latestMarks(options.marks ?? []),
  });

// 1. Ordering --------------------------------------------------------------------

test("tracking: To review is oldest submission first, tie-break chapter then question position", () => {
  const [a, b, c, d] = [q(2, 1), q(1, 5), q(1, 2), q(1, 9)];
  const result = lists([a, b, c, d], [
    attempt(a, "2026-12-01T10:00:00Z"),
    attempt(b, "2026-12-01T09:00:00Z"),
    attempt(c, "2026-12-01T11:00:00Z"),
    attempt(d, "2026-12-01T11:00:00Z"), // same time as c: chapter 1, position 2 comes first
  ]);
  assert.deepEqual(result.toReview.map((item) => item.question.id), [b.id, a.id, c.id, d.id]);
  // Never newest first.
  assert.notDeepEqual(result.toReview.map((item) => item.question.id), [c.id, d.id, a.id, b.id]);
});

// 2. One list per answer ------------------------------------------------------

test("tracking: a graded answer leaves To review and appears only in Graded", () => {
  const question = q(1, 1);
  const before = lists([question], [attempt(question, "2026-12-01T09:00:00Z")]);
  assert.equal(before.toReview.length, 1);
  assert.equal(before.graded.length, 0);
  const after = lists([question], [attempt(question, "2026-12-01T09:00:00Z", [{ outcome: "clear", reviewedAt: "2026-12-01T10:00:00Z" }])]);
  assert.equal(after.toReview.length, 0);
  assert.deepEqual(after.graded.map((item) => item.question.id), [question.id]);
});

test("tracking: no answer is ever in two lists, and every question is in exactly one", () => {
  const questions = Array.from({ length: 12 }, (_, index) => q(1 + (index % 3), index + 1, index % 2 ? "multiple_choice" : "written"));
  const attempts = questions.slice(0, 9).map((question, index) =>
    attempt(question, `2026-12-01T0${index}:00:00Z`, index % 3 === 0 ? [] : [{ outcome: (["clear", "developing", "revisit"] as const)[index % 3], reviewedAt: "2026-12-02T00:00:00Z" }]),
  );
  const result = lists(questions, attempts, { reopenedAt: { 2: "2026-12-03T00:00:00Z" } });
  const ids = [...result.toReview.map((item) => item.question.id), ...result.graded.map((item) => item.question.id), ...result.notAnswered.map((question) => question.id)];
  assert.equal(ids.length, questions.length);
  assert.equal(new Set(ids).size, questions.length);
  const toReview = new Set(result.toReview.map((item) => item.question.id));
  for (const item of result.graded) assert.equal(toReview.has(item.question.id), false);
});

test("tracking: Not answered lists questions with no submitted answer (drafts are never attempts)", () => {
  const [a, b] = [q(1, 1), q(1, 2)];
  const result = lists([a, b], [attempt(a, "2026-12-01T09:00:00Z")]);
  assert.deepEqual(result.notAnswered.map((question) => question.id), [b.id]);
  assert.equal(reviewerListOf(undefined, null), "not_answered");
});

// 3. Filters and counts --------------------------------------------------------

test("tracking: Graded filters and counts (Correct, Incorrect, Incomplete, I don't know, Withdrawn)", () => {
  const questions = [q(1, 1, "multiple_choice"), q(1, 2, "multiple_choice"), q(1, 3), q(1, 4), q(1, 5, "multiple_choice"), q(1, 6)];
  const reviewed = (question: Q, outcome: "clear" | "developing" | "revisit" | "not_assessed", answer?: { text: string; parts: Record<string, string>; choice?: string }) =>
    attempt(question, "2026-12-01T09:00:00Z", [{ outcome, reviewedAt: "2026-12-01T10:00:00Z" }], answer);
  const attempts = [
    reviewed(questions[0], "clear", { text: "", parts: {}, choice: "a" }),
    reviewed(questions[1], "revisit", { text: "", parts: {}, choice: "b" }),
    reviewed(questions[2], "developing"),
    reviewed(questions[3], "revisit"), // Restudy needed counts as Incorrect
    reviewed(questions[4], "not_assessed", { text: "", parts: {}, choice: "dont-know" }),
    reviewed(questions[5], "clear"),
  ];
  const result = lists(questions, attempts, { withdrawn: [attempts[5].id] });
  const counts = gradedCounts(result.graded);
  assert.deepEqual(counts, { all: 6, correct: 2, incorrect: 2, incomplete: 1, dont_know: 1, withdrawn: 1 });
  assert.deepEqual(result.graded.filter((item) => matchesGradedFilter(item, "incorrect")).map((item) => item.question.position), [2, 4]);
  assert.deepEqual(result.graded.filter((item) => matchesGradedFilter(item, "withdrawn")).map((item) => item.question.position), [6]);
});

test("tracking: Graded sorts by question order (default) or most recently graded", () => {
  const [a, b] = [q(1, 1), q(1, 2)];
  const result = lists([a, b], [
    attempt(a, "2026-12-01T09:00:00Z", [{ outcome: "clear", reviewedAt: "2026-12-05T00:00:00Z" }]),
    attempt(b, "2026-12-01T09:00:00Z", [{ outcome: "clear", reviewedAt: "2026-12-02T00:00:00Z" }]),
  ]);
  assert.deepEqual(sortGraded(result.graded, "question").map((item) => item.question.position), [1, 2]);
  assert.deepEqual(sortGraded(result.graded, "graded").map((item) => item.question.position), [1, 2]);
  const later = lists([a, b], [
    attempt(a, "2026-12-01T09:00:00Z", [{ outcome: "clear", reviewedAt: "2026-12-02T00:00:00Z" }]),
    attempt(b, "2026-12-01T09:00:00Z", [{ outcome: "clear", reviewedAt: "2026-12-05T00:00:00Z" }]),
  ]);
  assert.deepEqual(sortGraded(later.graded, "graded").map((item) => item.question.position), [2, 1]);
});

// 4. Back to To review -----------------------------------------------------------

test("tracking: a re-answer or a reopen moves an answer back to To review; a new grade moves it back to Graded", () => {
  const question = q(3, 4);
  const first = attempt(question, "2026-12-01T09:00:00Z", [{ outcome: "clear", reviewedAt: "2026-12-01T10:00:00Z" }]);
  assert.equal(lists([question], [first]).graded.length, 1);
  // She answers again: a new attempt has no review yet.
  const second = attempt(question, "2026-12-02T09:00:00Z", [], undefined, 2);
  assert.deepEqual(lists([question], [second]).toReview.map((item) => item.attempt.attemptNumber), [2]);
  // David reopens the chapter after grading.
  const reopened = lists([question], [first], { reopenedAt: { 3: "2026-12-01T12:00:00Z" } });
  assert.equal(reopened.graded.length, 0);
  assert.equal(reopened.toReview[0].reopened, true);
  // He grades again after the reopen: back in Graded.
  const regraded = attempt(question, "2026-12-01T09:00:00Z", [
    { outcome: "clear", reviewedAt: "2026-12-01T10:00:00Z" },
    { outcome: "developing", reviewedAt: "2026-12-01T13:00:00Z" },
  ]);
  assert.equal(lists([question], [regraded], { reopenedAt: { 3: "2026-12-01T12:00:00Z" } }).graded.length, 1);
  // Changing a grade or withdrawing keeps it in Graded.
  assert.equal(lists([question], [regraded], { withdrawn: [regraded.id] }).graded.length, 1);
});

// 5. New until Mark as read --------------------------------------------------------

test("tracking: new stays new after viewing, reload and navigation; only Mark as read clears it", () => {
  const question = q(1, 1);
  const answer = attempt(question, "2026-12-01T09:00:00Z");
  // Viewing writes nothing, so every reload derives the same state: still new.
  for (let reload = 0; reload < 3; reload += 1) assert.equal(lists([question], [answer]).toReview[0].isNew, true);
  const marks: ReadMark[] = [{ kind: "answer", itemId: answer.id, state: "read", createdAt: "2026-12-01T10:00:00Z" }];
  assert.equal(lists([question], [answer], { marks }).toReview[0].isNew, false);
  // Mark as unread: the latest row wins (append-only).
  marks.push({ kind: "answer", itemId: answer.id, state: "unread", createdAt: "2026-12-01T11:00:00Z" });
  assert.equal(lists([question], [answer], { marks }).toReview[0].isNew, true);
  // Order of rows from the database does not matter; time decides.
  assert.equal(isNewItem(latestMarks([...marks].reverse()), "answer", answer.id), true);

  // Opening pages must not clear anything.
  assert.doesNotMatch(read("src/components/placement/chapter-details.tsx"), /markFeedbackSeen|onToggle|Action/);
  assert.match(read("src/components/replies/reply-thread.tsx"), /const manualRead = props\.questionId\.startsWith\("pt-"\)/);
  assert.match(read("src/components/replies/reply-thread.tsx"), /if \(manualRead \|\| !open/);
  assert.match(read("src/app/study/reply-actions.ts"), /if \(!known \|\| known\.startsWith\("pt-"\)\) return;/);
  // The only caller of the mark action is the button's click.
  const button = read("src/components/placement/mark-read-button.tsx");
  assert.match(button, /onClick=\{\(\) => startTransition\(async \(\) => setResult\(await markPlacementItemsAction/);
  assert.doesNotMatch(button, /useEffect/);
});

test("tracking: Mark all as read clears every new item in the list", () => {
  const questions = [q(1, 1), q(1, 2), q(1, 3)];
  const answers = questions.map((question, index) => attempt(question, `2026-12-01T0${index}:00:00Z`));
  assert.equal(lists(questions, answers).toReview.filter((item) => item.isNew).length, 3);
  const marks = answers.map((entry): ReadMark => ({ kind: "answer", itemId: entry.id, state: "read", createdAt: "2026-12-02T00:00:00Z" }));
  assert.equal(lists(questions, answers, { marks }).toReview.filter((item) => item.isNew).length, 0);
  const page = read("src/app/study/review/placement/page.tsx");
  assert.match(page, /items=\{newAnswers\.map\(\(item\) => \(\{ kind: "answer" as const, itemId: item\.attempt\.id \}\)\)\} label="Mark all as read"/);
  assert.match(page, /items=\{unreadReplyIds\} label="Mark all as read"/);
  assert.match(read("src/app/study/placement/page.tsx"), /<MarkReadButton items=\{allNew\} label="Mark all as read" \/>/);
});

test("tracking: a re-grade or a new reply makes the item new again", () => {
  // Learner results are keyed by review id: a re-grade is a new review, so it is new.
  const marks = latestMarks([{ kind: "result", itemId: "review-1", state: "read", createdAt: "2026-12-01T00:00:00Z" }]);
  assert.equal(isNewItem(marks, "result", "review-1"), false);
  assert.equal(isNewItem(marks, "result", "review-2"), true);
  // Seen before Mark as read existed (feedback_views): stays read unless marked unread.
  assert.equal(isNewItem(new Map(), "result", "old-review", true), false);
  // Threads: a reply after the newest marked-read reply is new.
  const replies = [{ id: "r1", createdAt: "2026-12-01T09:00:00Z" }, { id: "r2", createdAt: "2026-12-01T10:00:00Z" }];
  const replyMarks = latestMarks([{ kind: "reply", itemId: "r2", state: "read", createdAt: "2026-12-01T11:00:00Z" }]);
  assert.equal(threadReadPoint(undefined, replies, replyMarks), "2026-12-01T10:00:00.000Z");
  const later = { id: "r3", createdAt: "2026-12-01T12:00:00Z" };
  assert.ok(Date.parse(later.createdAt) > Date.parse(threadReadPoint(undefined, [...replies, later], replyMarks)!));
  assert.equal(threadReadPoint("2026-11-30T00:00:00Z", replies, new Map()), "2026-11-30T00:00:00.000Z"); // old reply_reads marker still counts
  assert.match(read("src/lib/placement/learner-results.ts"), /isNewItem\(marks, "result", reviewId, seen\?\.has\(reviewId\) \?\? false\)/);
});

// 6. Learner side --------------------------------------------------------------------

test("tracking: learner states and filter (All, New, Graded, Waiting)", () => {
  assert.equal(learnerQuestionState(true, true), "graded");
  assert.equal(learnerQuestionState(false, true), "waiting");
  assert.equal(learnerQuestionState(false, false), "not_answered");
  assert.equal(matchesLearnerFilter("graded", false, "graded"), true);
  assert.equal(matchesLearnerFilter("waiting", false, "graded"), false);
  assert.equal(matchesLearnerFilter("not_answered", true, "new"), true);
  assert.equal(matchesLearnerFilter("not_answered", false, "all"), true);
  assert.equal(parseLearnerFilter("waiting"), "waiting");
  assert.equal(parseLearnerFilter("<script>"), "all");
});

test("tracking: the learner never receives private fields", () => {
  for (const file of ["src/app/study/placement/page.tsx", "src/lib/placement/tracking.ts", "src/lib/placement/learner-results.ts", "src/components/placement/mark-read-button.tsx", "src/app/study/placement-read-actions.ts", "src/lib/placement/read-marks.ts"]) {
    const text = read(file);
    assert.doesNotMatch(text, /answer-keys|answerKeys|correctOption|modelAnswer|keyPoints|teachingNote|descriptors|misconceptions/, file);
  }
  const page = read("src/app/study/placement/page.tsx");
  assert.doesNotMatch(page, /\.comments|reviewerTracking|overriddenKey|keyMatch/);
  // Her result text comes only from the outcome.
  assert.match(page, /learnerResult\(question\.type, submitted\?\.answer, latestOutcome\(submitted\)\)/);
});

test("tracking: another learner's data is never shown or marked", () => {
  const viewerLauren = { userId: "user_lauren", role: "learner" };
  assert.equal(canAccessThread(viewerLauren, "user_other", []), false);
  assert.equal(canAccessThread({ userId: "user_david", role: "reviewer" }, "user_other", ["user_lauren"]), false);
  const store = read("src/lib/placement/read-marks.ts");
  assert.match(store, /await assertAccess\(viewer, learnerId\);\n  const result = await db\(\)\n    \.from\("read_marks"\)/);
  assert.match(store, /\.eq\("clerk_user_id", viewer\.userId\)\n    \.eq\("learner_clerk_user_id", learnerId\)/);
  // Only this learner's placement items can be marked.
  assert.match(store, /\.from\("question_attempts"\)\.select\("id, question_id"\)\.in\("id", ids\)\.eq\("clerk_user_id", learnerId\)/);
  assert.match(store, /\.eq\("question_attempts\.clerk_user_id", learnerId\)/);
  assert.match(store, /\.from\("answer_replies"\)\.select\("id, question_id, sender_clerk_user_id"\)\.in\("id", ids\)\.eq\("learner_clerk_user_id", learnerId\)/);
  assert.match(store, /reviewer: \["answer", "reply"\], learner: \["result", "reply"\]/);
  // A learner always marks her own items: the browser cannot choose another learner.
  assert.match(read("src/app/study/placement-read-actions.ts"), /const learnerId = viewer\.role === "learner" \? viewer\.userId : String\(input\?\.learnerId \?\? ""\);/);
  // Reviewer lists come from reviewQueue (assigned, consented learners only) and are filtered to one learner.
  assert.match(read("src/lib/placement/reviewer-tracking.ts"), /attempt\.learnerId === learnerId && isPlacementQuestionId\(attempt\.questionId\)/);
  // A learner id in the link must still be one of his learners.
  assert.match(read("src/app/study/review/placement/page.tsx"), /learners\.find\(\(learner\) => learner\.id === view\.learner\) \?\? learners\[0\]/);
  assert.equal(parseReviewerView({ learner: "x' or 1=1" }).learner, null);
});

// 7. Storage, state memory and the shared queue ---------------------------------------------

test("tracking: migration 0011 is additive, append-only, RLS on with no policies, browser access revoked", () => {
  const sql = read("supabase/migrations/0011_read_marks.sql");
  assert.match(sql, /create table if not exists public\.read_marks/);
  assert.match(sql, /alter table public\.read_marks enable row level security;/);
  assert.match(sql, /revoke all on public\.read_marks from anon, authenticated;/);
  assert.match(sql, /before update or delete on public\.read_marks\s+for each row execute function public\.prevent_history_change\(\)/);
  assert.match(sql, /placement_reviewer_may_act\(new\.clerk_user_id, new\.learner_clerk_user_id\)/);
  const code = sql.replace(/--.*$/gm, "");
  assert.doesNotMatch(code, /create policy|drop table|delete from|update public|alter table public\.(?!read_marks)/i);
  // The app only ever inserts read marks.
  assert.doesNotMatch(read("src/lib/placement/read-marks.ts"), /\.(update|upsert|delete)\(/);
});

test("tracking: David's list choice is kept in the link and remembered when he returns", () => {
  const view = parseReviewerView({ list: "graded", filter: "withdrawn", sort: "graded", learner: "user_abc" });
  assert.deepEqual(view, { list: "graded", filter: "withdrawn", sort: "graded", learner: "user_abc" });
  assert.deepEqual(parseReviewerView(Object.fromEntries(new URLSearchParams(reviewerViewQuery(view)))), view);
  assert.deepEqual(parseReviewerView({}), { list: "to_review", filter: "all", sort: "question", learner: null });
  const page = read("src/app/study/review/placement/page.tsx");
  assert.match(page, /const remembered = params\.list \? null : \(await cookies\(\)\)\.get\(REVIEW_VIEW_COOKIE\)\?\.value;/);
  assert.match(page, /<RememberView query=/);
});

test("tracking: the shared Review queue keeps introductory items as before and links to the Placement lists", () => {
  const page = read("src/app/study/review/page.tsx");
  assert.match(page, /\.filter\(\(attempt\) => !isPlacementQuestionId\(attempt\.questionId\)\)/);
  assert.match(page, /To review \{placementSummary\.toReview\} · Graded \{placementSummary\.graded\}/);
  // Introductory rules unchanged: pending = not reviewed; reviewQueueItems itself is untouched.
  assert.match(page, /const awaiting = items\.filter\(\(item\) => item\.pending\)/);
  assert.match(read("src/lib/attempts/progress.ts"), /\.sort\(\(a, b\) => b\.latest\.submittedAt\.localeCompare\(a\.latest\.submittedAt\)\)/);
  assert.match(read("src/components/nav/nav-config.ts"), /label: "Placement Results", href: "\/study\/review\/placement", badge: "new-placement-answers"/);
  assert.match(read("src/components/nav/nav-data.tsx"), /placementAnswers = \(await placementReviewerSummary\(\{ userId, role \}\)\)\?\.newAnswers \?\? 0;/);
});
