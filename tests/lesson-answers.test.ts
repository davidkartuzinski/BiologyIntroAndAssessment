import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readableResponse, type EntryBlock } from "../src/content/teaching-patterns/responses.ts";
import { TEACHING_PATTERNS, teachingPatternBlockSchema } from "../src/content/teaching-patterns/schema.ts";
import { placeInQueue } from "../src/lib/attempts/progress.ts";
import { activityName, isLessonQuestionId, lessonQuestionId } from "../src/lib/lessons/answers.ts";
import { sameEntry } from "../src/lib/lessons/same-entry.ts";

/** Answers sent from a lesson for grading (2026-12-27). */

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const example = (slug: keyof typeof TEACHING_PATTERNS) => teachingPatternBlockSchema.parse({ id: "block", type: "teaching-pattern", pattern: slug, props: TEACHING_PATTERNS[slug].example }) as EntryBlock;
const words = (slug: keyof typeof TEACHING_PATTERNS, answers: Record<string, string>) => readableResponse(example(slug), answers).map((row) => row.value);

test("lesson answers: the stored ID is fixed, fits the database and differs per lesson", () => {
  const id = lessonQuestionId("biology", "diffusion", "q1");
  assert.match(id, /^ls-[0-9a-f]{40}$/);
  assert.equal(id, lessonQuestionId("biology", "diffusion", "q1"));
  assert.notEqual(id, lessonQuestionId("biology", "osmosis", "q1"));
  assert.notEqual(lessonQuestionId("a", "b-c", "d"), lessonQuestionId("a-b", "c", "d"));
  assert.ok(isLessonQuestionId(id) && !isLessonQuestionId("intro-q1") && !isLessonQuestionId("pt-ch01-q01"));
});

test("lesson answers: the grader reads words, not saved codes", () => {
  assert.deepEqual(words("sequence-it", { order: "ethanol,boil-water,iodine,observe" }), [
    "1. Put the leaf in hot ethanol, using a water bath and no flame.\n2. Put the leaf in boiling water.\n3. Add iodine solution.\n4. Look for a blue-black colour.\nRemoved: Add Benedict's solution.",
  ]);
  assert.deepEqual(words("prove-it-right-or-wrong", { for: "Because", verdict: "unsure" }), ["Because", "I need more evidence"]);
  const judge = example("good-judgement");
  assert.ok(judge.type === "teaching-pattern" && judge.pattern === "good-judgement");
  const action = judge.props.scenarios[0].actions[0];
  assert.deepEqual(words("good-judgement", { "scenario-1-action": action.id }), [action.text]);
});

test("lesson answers: an activity is named after what it is about", () => {
  assert.match(activityName(example("explain-it-to-someone")), /^Explain it to someone, “.+”$/);
  assert.equal(activityName(example("learn-the-words-first")), "Learn the words first");
});

test("lesson answers: empty boxes and empty parts do not count as an answer", () => {
  assert.deepEqual(words("break-it-into-parts", { parts: "1. \n2.  ", reason: " " }), []);
  assert.equal(words("break-it-into-parts", { parts: "1. First\n2. " }).length, 1);
  assert.ok(sameEntry({ a: "x", b: "" }, { a: "x" }) && !sameEntry({ a: "x" }, { a: "y" }));
});

test("lesson answers: the queue says which answer comes next", () => {
  const attempt = (id: string, day: number, reviewed = false) => ({ id, learnerId: "l", questionId: id, attemptNumber: 1, submittedAt: `2026-12-0${day}`, humanReviews: reviewed ? [{ outcome: "clear" as const, reviewedAt: "2026-12-09" }] : [] });
  const all = [attempt("a", 3), attempt("b", 2), attempt("c", 1), attempt("done", 4, true)];
  assert.deepEqual(placeInQueue(all, "b"), { place: 1, total: 3, nextId: "c" });
  assert.deepEqual(placeInQueue(all, "c"), { place: 2, total: 3, nextId: "a" });
  assert.deepEqual(placeInQueue([attempt("a", 1)], "a"), { place: 0, total: 1, nextId: null });
});

test("lesson answers: a student sends only their own, with consent, and never sees the written answer", () => {
  assert.match(read("src/app/study/lesson-entry-actions.ts").split("sendEntryAction")[1], /if \(viewer\.role !== "learner"\) return[\s\S]*sendEntry\(viewer\.userId,/);
  const send = read("src/lib/lessons/published.ts").split("export async function sendEntry")[1];
  assert.ok(send.indexOf("reviewer_access") > 0 && send.indexOf("reviewer_access") < send.indexOf("await submitAttempt("));
  const marking = read("src/lib/lessons/sent.ts").split("export async function markingFor")[1].split("export")[0];
  assert.ok(marking.indexOf("attemptForReviewer(") < marking.indexOf('select("private")'));
  for (const page of ["src/app/study/lessons/[subject]/[id]/page.tsx", "src/app/study/progress/page.tsx", "src/components/lessons/sent-answer.tsx", "src/components/lessons/lesson-view.tsx"]) assert.doesNotMatch(read(page), /markingFor|LessonAnswerKey/, page);
});
