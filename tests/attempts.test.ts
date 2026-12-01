import assert from "node:assert/strict";
import { test } from "node:test";
import { checkUpload, displayStatus, isEmptyAnswer, normaliseAnswer, sniffImageType } from "../src/lib/attempts/logic.ts";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
const heic = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypheic"), 0, 0]);
const pdf = new TextEncoder().encode("%PDF-1.7 not an image");

test("image type comes from file bytes, not names", () => {
  assert.equal(sniffImageType(jpeg), "image/jpeg");
  assert.equal(sniffImageType(png), "image/png");
  assert.equal(sniffImageType(webp), "image/webp");
  assert.equal(sniffImageType(pdf), null);
});

test("HEIC is rejected with a helpful message", () => {
  const result = checkUpload(heic, 0, 5);
  assert.equal(result.ok, false);
  assert.match(result.ok ? "" : result.message, /HEIC/);
});

test("size and count limits are enforced", () => {
  assert.equal(checkUpload(new Uint8Array(10 * 1024 * 1024 + 1).fill(0xff), 0, 5).ok, false);
  assert.equal(checkUpload(jpeg, 5, 5).ok, false);
  assert.equal(checkUpload(new Uint8Array(), 0, 5).ok, false);
  assert.equal(checkUpload(pdf, 0, 5).ok, false);
  assert.deepEqual(checkUpload(jpeg, 4, 5), { ok: true, type: "image/jpeg" });
});

test("a human review takes precedence but AI status is used when no human review exists", () => {
  assert.deepEqual(displayStatus("clear", "revisit"), { source: "human", status: "clear" });
  assert.deepEqual(displayStatus(null, "revisit"), { source: "ai", status: "revisit" });
  assert.deepEqual(displayStatus(null, null), { source: "none", status: "awaiting_feedback" });
});

test("answers keep only known parts and enforce length", () => {
  const result = normaliseAnswer({ parts: { a: " seven ", injected: "x" } }, ["a", "b"]);
  assert.deepEqual(result, { ok: true, answer: { text: "", parts: { a: "seven", b: "" } } });
  assert.equal(normaliseAnswer({ text: "x".repeat(5001) }, []).ok, false);
  assert.equal(isEmptyAnswer({ text: "", parts: { a: "" } }), true);
});

import { progressSummary, questionProgress } from "../src/lib/attempts/progress.ts";

test("progress counts questions, not attempts", () => {
  const questions = [
    { id: "q1", number: 1, title: "One", isReflection: false },
    { id: "q2", number: 2, title: "Two", isReflection: false },
    { id: "q3", number: 3, title: "Three", isReflection: false },
  ];
  const at = (questionId: string, n: number, reviews: { outcome: "clear" | "developing"; reviewedAt: string }[]) => ({ id: `${questionId}-${n}`, learnerId: "l", questionId, attemptNumber: n, submittedAt: `2026-11-19T0${n}:00:00Z`, humanReviews: reviews });
  const rows = questionProgress(questions, [
    at("q1", 1, [{ outcome: "clear", reviewedAt: "2026-11-19T05:00:00Z" }]),
    at("q1", 2, []),
    at("q2", 1, [{ outcome: "developing", reviewedAt: "2026-11-19T05:00:00Z" }]),
  ]);
  assert.equal(rows[0].label, "Submitted — awaiting review");
  assert.equal(rows[1].label, "Reviewed: Incomplete, needs more — another attempt suggested");
  assert.equal(rows[2].state, "not_started");
  const summary = progressSummary(rows);
  assert.equal(summary.submitted, 2);
  assert.equal(summary.totalAttempts, 3);
});

import { addPending, canRemoveAttachment, removeConfirmed, startRemove, uploadFinished } from "../src/lib/attempts/photo-list.ts";
import { canReviewAttempt, latestAttempts, reviewQueueItems, supersededBy } from "../src/lib/attempts/progress.ts";

// Photo removal ----------------------------------------------------------------

test("removing one uploaded photo leaves the others and asks the server to delete only it", () => {
  let items = addPending([], "a", "a.jpg").items;
  items = addPending(items, "b", "b.jpg").items;
  items = uploadFinished(items, "a", "att-a").items;
  items = uploadFinished(items, "b", "att-b").items;
  const change = startRemove(items, "a");
  assert.equal(change.deleteOnServer, "att-a");
  const after = removeConfirmed(change.items, "a").items;
  assert.deepEqual(after.map((item) => item.attachmentId), ["att-b"]);
});

test("a removed photo is excluded, and the same file can be added again", () => {
  let items = uploadFinished(addPending([], "a", "leaf.jpg").items, "a", "att-a").items;
  items = removeConfirmed(startRemove(items, "a").items, "a").items;
  assert.equal(items.length, 0);
  items = addPending(items, "a2", "leaf.jpg").items;
  assert.deepEqual(items.map((item) => item.name), ["leaf.jpg"]);
});

test("removing during upload does not let the late response restore the photo", () => {
  let items = addPending([], "a", "a.jpg").items;
  const removed = startRemove(items, "a");
  assert.equal(removed.deleteOnServer, undefined); // nothing stored yet
  items = removed.items;
  const late = uploadFinished(items, "a", "att-late");
  assert.equal(late.items.length, 0);
  assert.equal(late.deleteOnServer, "att-late"); // stored copy is cleaned up
});

test("photos linked to a submitted attempt, or owned by someone else, cannot be removed", () => {
  assert.equal(canRemoveAttachment({ ownerId: "lauren", attemptId: null }, "lauren"), true);
  assert.equal(canRemoveAttachment({ ownerId: "lauren", attemptId: "attempt-1" }, "lauren"), false);
  assert.equal(canRemoveAttachment({ ownerId: "lauren", attemptId: null }, "david"), false);
});

// Question-level review --------------------------------------------------------

const attempt = (n: number, reviews: { outcome: "clear" | "developing" | "revisit"; reviewedAt: string }[] = [], questionId = "q11", learnerId = "lauren") => ({
  id: `${learnerId}-${questionId}-${n}`,
  learnerId,
  questionId,
  attemptNumber: n,
  submittedAt: `2026-11-19T0${n}:00:00Z`,
  humanReviews: reviews,
});

test("three submitted attempts produce one queue item for attempt 3", () => {
  const items = reviewQueueItems([attempt(1), attempt(2), attempt(3)]);
  assert.equal(items.length, 1);
  assert.equal(items[0].latest.attemptNumber, 3);
  assert.equal(items[0].pending, true);
  assert.equal(items[0].attemptCount, 3);
});

test("reviewing attempt 3 resolves the question; attempts 1 and 2 are kept and not pending", () => {
  const all = [attempt(1), attempt(2), attempt(3, [{ outcome: "clear", reviewedAt: "2026-11-19T10:00:00Z" }])];
  const items = reviewQueueItems(all);
  assert.equal(items.filter((item) => item.pending).length, 0);
  assert.equal(all.length, 3);
  assert.equal(supersededBy(all[0], all), 3);
  assert.equal(all[0].humanReviews.length, 0); // no artificial review on old attempts
});

test("a later attempt reopens the question and points only at the new attempt", () => {
  const all = [attempt(1), attempt(2), attempt(3, [{ outcome: "clear", reviewedAt: "2026-11-19T10:00:00Z" }]), attempt(4)];
  const items = reviewQueueItems(all);
  assert.equal(items.length, 1);
  assert.equal(items[0].latest.attemptNumber, 4);
  assert.equal(items[0].pending, true);
  assert.equal(all[2].humanReviews[0].outcome, "clear"); // attempt 3's review is kept
});

test("a draft does not supersede a submission", () => {
  const rows = questionProgress([{ id: "q11", number: 11, title: "Obs", isReflection: false }], [attempt(1)], new Set(["q11"]));
  assert.equal(rows[0].state, "awaiting_review");
  const draftOnly = questionProgress([{ id: "q11", number: 11, title: "Obs", isReflection: false }], [], new Set(["q11"]));
  assert.equal(draftOnly[0].state, "draft");
});

test("reviewing an older attempt is refused when a newer one is pending", () => {
  const all = [attempt(3), attempt(4)];
  assert.deepEqual(canReviewAttempt(all[0], all), { ok: false, latestAttemptNumber: 4 });
  assert.deepEqual(canReviewAttempt(all[1], all), { ok: true });
});

test("reviewed keeps the actual outcome and does not imply mastery", () => {
  const rows = questionProgress([{ id: "q11", number: 11, title: "Obs", isReflection: false }], [attempt(1, [{ outcome: "revisit", reviewedAt: "2026-11-19T10:00:00Z" }])]);
  assert.equal(rows[0].state, "reviewed");
  assert.equal(rows[0].outcome, "revisit");
  assert.equal(rows[0].anotherAttemptSuggested, true);
  assert.match(rows[0].label, /Incorrect, needs restudy — another attempt suggested/);
});

test("attempts are grouped per learner and question, never across them", () => {
  const latest = latestAttempts([attempt(2, [], "q1"), attempt(1, [], "q2"), attempt(5, [], "q1", "other")]);
  assert.equal(latest.length, 3);
});

import { describeSupport, reviewStateClass, reviewStateLabel, unreadReviewIds } from "../src/lib/attempts/review-status.ts";

// Shared status mapping, support labels, unread feedback ------------------------

test("each review state has one label and one style, and the four outcome colours match the agreed palette", () => {
  for (const state of Object.keys(reviewStateLabel) as (keyof typeof reviewStateLabel)[]) {
    assert.ok(reviewStateLabel[state].length > 0);
    assert.ok(reviewStateClass[state].length > 0);
  }
  assert.match(reviewStateClass.clear, /green/);
  assert.match(reviewStateClass.developing, /yellow/);
  assert.match(reviewStateClass.revisit, /orange/);
  assert.match(reviewStateClass.not_assessed, /gray/);
  // Awaiting review must look different from the recorded outcome "Not assessed".
  assert.notEqual(reviewStateClass.awaiting_review, reviewStateClass.not_assessed);
  assert.notEqual(reviewStateLabel.awaiting_review, reviewStateLabel.not_assessed);
});

test("saving Revisit on the latest attempt gives the expected learner label", () => {
  const rows = questionProgress(
    [{ id: "intro-q2", number: 2, title: "Organisms and cells", isReflection: false }],
    [{ id: "a1", learnerId: "lauren", questionId: "intro-q2", attemptNumber: 1, submittedAt: "2026-11-18T17:09:22Z", humanReviews: [{ outcome: "revisit", reviewedAt: "2026-11-18T17:11:03Z" }] }],
  );
  assert.equal(rows[0].label, "Reviewed: Incorrect, needs restudy — another attempt suggested");
});

test("a revision after Revisit returns the question to awaiting review", () => {
  const rows = questionProgress(
    [{ id: "intro-q2", number: 2, title: "Organisms and cells", isReflection: false }],
    [
      { id: "a1", learnerId: "lauren", questionId: "intro-q2", attemptNumber: 1, submittedAt: "2026-11-18T17:09:22Z", humanReviews: [{ outcome: "revisit", reviewedAt: "2026-11-18T17:11:03Z" }] },
      { id: "a2", learnerId: "lauren", questionId: "intro-q2", attemptNumber: 2, submittedAt: "2026-11-18T18:00:00Z", humanReviews: [] },
    ],
  );
  assert.equal(rows[0].state, "awaiting_review");
  assert.equal(rows[0].outcome, null); // the old Revisit is history, not the current outcome
});

test("support used shows the exact saved choice or Not recorded", () => {
  assert.equal(describeSupport("I"), "Independent (I)");
  assert.equal(describeSupport("N"), "Used notes or dictionary (N)");
  assert.equal(describeSupport("H"), "Discussed with someone (H)");
  assert.equal(describeSupport(null), "Not recorded");
});

test("unread feedback counts only the newest review on each latest attempt and clears once seen", () => {
  const latest = [
    { humanReviews: [{ id: "r-new", reviewedAt: "2026-11-19T02:00:00Z" }, { id: "r-old", reviewedAt: "2026-11-19T01:00:00Z" }] },
    { humanReviews: [] },
  ];
  assert.deepEqual(unreadReviewIds(latest, new Set()), ["r-new"]);
  assert.deepEqual(unreadReviewIds(latest, new Set(["r-new"])), []);
});

test("pending counts follow questions, not attempts, across several questions", () => {
  const at = (q: string, n: number, reviewed: boolean) => ({ id: `${q}${n}`, learnerId: "lauren", questionId: q, attemptNumber: n, submittedAt: `2026-11-19T0${n}:00:00Z`, humanReviews: reviewed ? [{ outcome: "clear" as const, reviewedAt: "2026-11-19T09:00:00Z" }] : [] });
  const items = reviewQueueItems([at("q1", 1, false), at("q1", 2, false), at("q1", 3, false), at("q2", 1, true), at("q3", 1, true), at("q3", 2, false)]);
  assert.equal(items.filter((item) => item.pending).length, 2); // q1 (attempt 3) and q3 (attempt 2)
});

import { hasChanges, wordDiff } from "../src/lib/attempts/word-diff.ts";

const render = (segments: ReturnType<typeof wordDiff>) =>
  segments.map((s) => (s.type === "same" ? s.text : s.type === "added" ? `[+${s.text}]` : `[-${s.text}]`)).join("");

test("diff: the agreed example reads as additions and one replacement", () => {
  const out = render(wordDiff("I checked the cable placed the fuse.", "I checked the cable and replaced the damaged plug."));
  assert.equal(out, "I checked the cable [-placed ][+and replaced ]the [-fuse. ][+damaged plug.]");
});

test("diff: added wording", () => {
  assert.equal(render(wordDiff("Cells are small.", "Cells are very small.")), "Cells are [+very ]small.");
});

test("diff: deleted wording", () => {
  assert.equal(render(wordDiff("Cells are very small.", "Cells are small.")), "Cells are [-very ]small.");
});

test("diff: unchanged text has no markings and line breaks are kept", () => {
  const segments = wordDiff("Line one.\nLine two.", "Line one.\nLine two.");
  assert.equal(hasChanges(segments), false);
  assert.equal(render(segments), "Line one.\nLine two.");
});

test("diff: never alters either answer — joining sides reproduces them", () => {
  const before = "A bacterium is one organism.\n\nIt has one cell.";
  const after = "A bacterium is a whole organism.\nIt has only one cell.";
  const segments = wordDiff(before, after);
  const side = (keep: string) => segments.filter((s) => s.type === "same" || s.type === keep).map((s) => s.text).join("");
  assert.equal(side("added").replace(/\s+/g, " "), after.replace(/\s+/g, " "));
  assert.equal(side("removed").replace(/\s+/g, " ").trim(), before.replace(/\s+/g, " ").trim());
});

// Each side of a diff must rebuild that answer exactly, spaces and line breaks included.
const sideOf = (segments: ReturnType<typeof wordDiff>, keep: "added" | "removed") =>
  segments.filter((s) => s.type === "same" || s.type === keep).map((s) => s.text).join("");

test("diff: a fully replaced answer keeps the spaces in its added wording (intro-q9 part C)", () => {
  const before = "Not really, since it only looked at two water amounts in one set of condition. We will need to test different kind of seeds and do more tests before we can assume that it's the best amount.";
  const after = "Yes, I completely understand what you meant !!";
  const segments = wordDiff(before, after);
  assert.equal(sideOf(segments, "added"), after);
  assert.equal(sideOf(segments, "removed").trim(), before);
  assert.equal(render(segments), `[-${before} ][+${after}]`);
});

test("diff: added wording next to deleted and unchanged text keeps its spaces", () => {
  const before = "The membrane controls what enters and leaves, so you meant it is selective.";
  const after = "Yes, I completely understand what you meant!!";
  const segments = wordDiff(before, after);
  assert.equal(sideOf(segments, "added"), after);
  for (const s of segments.filter((s) => s.type === "added")) assert.doesNotMatch(s.text, /[a-z,][A-Z]|Icompletely/);
});

test("diff: an answer extended by appending text marks only the addition (intro-q1)", () => {
  const before = "The definition of biology is the study of living organisms and its functions.";
  const after = `${before} What makes human cells different from other types of cells? How do plants respond and grow toward a light source?`;
  assert.equal(
    render(wordDiff(before, after)),
    `${before} [+What makes human cells different from other types of cells? How do plants respond and grow toward a light source?]`,
  );
});

test("diff: spaces and paragraph breaks are preserved in added, deleted, and unchanged text", () => {
  const before = "First idea.\n\nSecond  idea, old ending.";
  const after = "First idea.\n\nNew opening line.\nSecond  idea, new ending.";
  const segments = wordDiff(before, after);
  assert.equal(sideOf(segments, "added"), after);
  assert.equal(sideOf(segments, "removed"), before);
  assert.equal(render(segments), "First idea.\n\n[+New opening line.\n]Second  idea, [-old ][+new ]ending.");
});

test("diff: a deletion at the end stays separated from the unchanged text", () => {
  assert.equal(render(wordDiff("Cells are small. Very small.", "Cells are small.")), "Cells are small. [-Very small.]");
});

// Revising an answer: what the answer form starts with (intro-q9 investigation, 2026-12-01).

import { readFileSync } from "node:fs";
import { answerFormStart } from "../src/lib/attempts/logic.ts";

const q9Parts = ["a", "b", "c"];
const q9Attempt1 = {
  a: "Group C",
  b: "7 out of 10 seeds started growing in Group C, while only 3 out of 10 started growing in Group D",
  c: "Not really, since it only looked at two water amounts in one set of condition. We will need to test different kind of seeds and do more tests before we can assume that it's the best amount.",
};

/** Mirrors submitAttemptAction: the normalised answer is saved as the draft, then submitted. */
function submit(payload: { text?: string; parts?: Record<string, string> }, partIds: string[]) {
  const normalised = normaliseAnswer(payload, partIds);
  assert.ok(normalised.ok);
  const draft = { answer: normalised.answer, assistance: "I", unclearWords: "", updatedAt: "2026-11-28T16:24:10Z" };
  return { submitted: normalised.answer, draft };
}

function sourceOf(path: string, start: string) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `${start} not found in ${path}`);
  const next = source.indexOf("\nexport ", from + start.length);
  return source.slice(from, next === -1 ? undefined : next);
}

test("revising a multi-part answer: every part starts with the latest submitted value", () => {
  const { submitted, draft } = submit({ parts: q9Attempt1 }, q9Parts);
  const start = answerFormStart(draft);
  assert.ok(start);
  assert.deepEqual(start.parts, submitted.parts);
  for (const id of q9Parts) assert.equal(start.parts[id], q9Attempt1[id as keyof typeof q9Attempt1], `part ${id}`);
});

test("submitting saves the exact submitted answer as the draft before inserting the attempt", () => {
  const body = sourceOf("../src/app/study/actions.ts", "export async function submitAttemptAction");
  const draftAt = body.indexOf("await saveDraft(");
  const submitAt = body.indexOf("await submitAttempt(");
  assert.ok(draftAt !== -1 && submitAt !== -1 && draftAt < submitAt, "draft is saved before the attempt");
  const draftCall = body.slice(draftAt, submitAt);
  const submitCall = body.slice(submitAt, body.indexOf("});", submitAt));
  assert.match(draftCall, /answer: input\.answer,/);
  assert.match(submitCall, /answer: input\.answer,/);
});

test("editing only one part leaves the other parts unchanged in the new attempt", () => {
  const { draft } = submit({ parts: q9Attempt1 }, q9Parts);
  const start = answerFormStart(draft)!;
  // The form updates one part with { ...parts, [id]: value }.
  const edited = { ...start.parts, c: `${start.parts.c} We would also need more water amounts.` };
  const { submitted: attempt2 } = submit({ text: start.text, parts: edited }, q9Parts);
  assert.equal(attempt2.parts.a, q9Attempt1.a);
  assert.equal(attempt2.parts.b, q9Attempt1.b);
  assert.ok(attempt2.parts.c.startsWith(q9Attempt1.c), "the earlier part C wording is still there");
  assert.equal(attempt2.text, "");
});

test("a draft can never overwrite a submitted attempt, and an empty draft cannot be submitted", () => {
  const saveDraftBody = sourceOf("../src/lib/attempts/store.ts", "export async function saveDraft");
  assert.match(saveDraftBody, /from\("answer_drafts"\)/);
  assert.doesNotMatch(saveDraftBody, /question_attempts/);
  const emptyDraft = normaliseAnswer({ parts: { a: "", b: " ", c: "" } }, q9Parts);
  assert.ok(emptyDraft.ok);
  assert.equal(isEmptyAnswer(emptyDraft.answer), true); // submitAttemptAction refuses this
});

test("single-part questions still start with the latest submitted text", () => {
  const { submitted, draft } = submit({ text: "  Cells are the basic unit of life.  " }, []);
  const start = answerFormStart(draft);
  assert.deepEqual(start, { text: "Cells are the basic unit of life.", parts: {}, assistance: "I", unclearWords: "", updatedAt: draft.updatedAt });
  assert.equal(start?.text, submitted.text);
});

test("with no saved draft the form starts from nothing (first attempt)", () => {
  assert.equal(answerFormStart(undefined), null);
});

// Revising: previous answer shown and every box pre-filled from the latest submission.

import { revisionStart } from "../src/lib/attempts/logic.ts";

const q9Previous = { answer: { text: "", parts: { ...q9Attempt1 } }, assistance: "I", unclearWords: "" };
const draftOf = (parts: Record<string, string>, text = "") => ({ text, parts, assistance: "N", unclearWords: "", updatedAt: "2026-11-29T10:00:00Z" });

test("revise: with no draft, every part (a, b and c) starts with the latest submission", () => {
  const start = revisionStart(null, q9Previous, q9Parts);
  assert.equal(start.kind, "revise");
  assert.ok(start.kind === "revise");
  assert.deepEqual(start.parts, q9Attempt1);
  assert.equal(start.assistance, "I");
});

test("revise: a draft identical to the submission is used without asking", () => {
  const start = revisionStart(draftOf({ ...q9Attempt1 }), q9Previous, q9Parts);
  assert.ok(start.kind === "revise");
  assert.deepEqual(start.parts, q9Attempt1);
  assert.equal(start.assistance, "N"); // her saved support choice is kept
});

test("revise: an empty draft never silently hides the submitted answer", () => {
  const start = revisionStart(draftOf({ a: "", b: "", c: "" }), q9Previous, q9Parts);
  assert.equal(start.kind, "choose");
  assert.ok(start.kind === "choose");
  assert.deepEqual(start.submitted.answer.parts, q9Attempt1);
});

test("revise: a draft that changes only one part makes her choose instead of silently using it", () => {
  const start = revisionStart(draftOf({ ...q9Attempt1, c: "Edited but not submitted." }), q9Previous, q9Parts);
  assert.equal(start.kind, "choose");
});

test("revise: a part missing from the draft counts as different", () => {
  assert.equal(revisionStart(draftOf({ a: q9Attempt1.a, b: q9Attempt1.b }), q9Previous, q9Parts).kind, "choose");
});

test("revise: single-part questions pre-fill the text, and compare the text with the draft", () => {
  const previous = { answer: { text: "Line one.\nLine two.", parts: {} }, assistance: "H", unclearWords: "osmosis" };
  const start = revisionStart(null, previous, []);
  assert.ok(start.kind === "revise");
  assert.equal(start.text, "Line one.\nLine two.");
  assert.equal(start.unclearWords, "osmosis");
  assert.equal(revisionStart(draftOf({}, "Different."), previous, []).kind, "choose");
});

test("first attempt: no previous answer, the draft (or nothing) is used as before", () => {
  assert.deepEqual(revisionStart(null, null, q9Parts), { kind: "first", text: "", parts: {}, assistance: null, unclearWords: "" });
  const start = revisionStart(draftOf({ a: "Group C" }), null, q9Parts);
  assert.ok(start.kind === "first");
  assert.deepEqual(start.parts, { a: "Group C" });
});

test("diff: a small correction to a pre-filled answer shows as a small marked change, not a replacement", () => {
  const corrected = q9Attempt1.c.replace("one set of condition", "one set of conditions");
  assert.equal(render(wordDiff(q9Attempt1.c, corrected)), q9Attempt1.c.replace("condition. ", "[-condition. ][+conditions. ]"));
  const unchanged = wordDiff(q9Attempt1.a, q9Attempt1.a);
  assert.equal(hasChanges(unchanged), false); // parts she did not touch show no markings
});

test("the previous answer is rendered as escaped text with line breaks kept", () => {
  const form = readFileSync(new URL("../src/components/attempts/answer-form.tsx", import.meta.url), "utf8");
  assert.match(form, /Your previous answer/);
  assert.match(form, /whitespace-pre-wrap/);
  assert.doesNotMatch(form, /dangerouslySetInnerHTML/);
});
