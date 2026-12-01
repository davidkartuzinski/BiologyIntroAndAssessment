import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { DESCRIPTOR_LABELS, LEARNER_OUTCOME_MESSAGE, OUTCOME_LABELS, statusLabel } from "../src/lib/attempts/logic.ts";
import { reviewStateClass, reviewStateLabel } from "../src/lib/attempts/review-status.ts";
import { buildExportMarkdown, type ExportAttempt } from "../src/lib/export/markdown.ts";
import { placementMarkdown } from "../src/lib/export/placement.ts";
import { RESULT_LABEL, learnerResult, learnerResultText, type PlacementExportRow } from "../src/lib/placement/logic.ts";
import { courseContent } from "../src/content/course.ts";
import { validateCourse } from "../src/content/validate.ts";

const read = (path: string) => readFileSync(path, "utf8");

test("outcome labels: the four new display names, from one source, for David everywhere", () => {
  assert.deepEqual(
    { clear: OUTCOME_LABELS.clear, developing: OUTCOME_LABELS.developing, revisit: OUTCOME_LABELS.revisit, not_assessed: OUTCOME_LABELS.not_assessed },
    { clear: "Correct", developing: "Incomplete, needs more", revisit: "Incorrect, needs restudy", not_assessed: "Not graded, not applicable" },
  );
  for (const key of ["clear", "developing", "revisit", "not_assessed"] as const) {
    assert.equal(reviewStateLabel[key], OUTCOME_LABELS[key]); // badges and panels
    assert.equal(statusLabel[key], OUTCOME_LABELS[key]); // progress rows, history
    assert.equal(RESULT_LABEL[key], OUTCOME_LABELS[key]); // placement results and export
  }
  assert.equal(reviewStateLabel.awaiting_review, "Submitted — awaiting review"); // unchanged
  assert.deepEqual(DESCRIPTOR_LABELS, { clear: "Correct", developing: "Incomplete, needs more", revisit: "Incorrect, needs restudy" });
  // The grading form and the descriptor headings read from the same source.
  assert.match(read("src/components/attempts/review-forms.tsx"), /\{ value: "clear", label: OUTCOME_LABELS\.clear \}/);
  for (const file of ["src/app/study/review/placement/page.tsx", "src/components/placement/placement-attempt-review.tsx"]) {
    assert.match(read(file), /\{DESCRIPTOR_LABELS\.clear\}:[\s\S]*\{DESCRIPTOR_LABELS\.developing\}:[\s\S]*\{DESCRIPTOR_LABELS\.revisit\}:/, file);
    assert.match(read(file), /key\.descriptors\.clear/); // stored keys unchanged
  }
});

test("outcome labels: colours unchanged, and every status still has a text label", () => {
  assert.match(reviewStateClass.clear, /green/);
  assert.match(reviewStateClass.developing, /yellow/);
  assert.match(reviewStateClass.revisit, /orange/);
  assert.match(reviewStateClass.not_assessed, /gray/);
  for (const [state, label] of Object.entries(reviewStateLabel)) assert.ok(label.trim().length > 0, state);
});

test("outcome labels: Lauren's exact messages, on her panels, Progress table and placement results", () => {
  assert.deepEqual(LEARNER_OUTCOME_MESSAGE, {
    clear: "This answer was correctly answered.",
    developing: "Review your answer and see what additional information you can add.",
    revisit: "You will need to restudy this section.",
    not_assessed: "This answer was not graded.",
  });
  const written = learnerResult("written", { text: "x", parts: {} }, "revisit");
  assert.deepEqual(written, { kind: "label", label: "Incorrect, needs restudy", message: "You will need to restudy this section." });
  assert.deepEqual(learnerResult("written", undefined, null), { kind: "label", label: "Not yet reviewed", message: null });
  // Multiple choice keeps "right / wrong / you didn't know" — no outcome label leaks into it.
  for (const outcome of ["clear", "revisit", "not_assessed"] as const) {
    const text = learnerResultText(learnerResult("multiple_choice", { text: "", parts: {}, choice: outcome === "not_assessed" ? "dont-know" : "a" }, outcome));
    assert.match(text, /^(You answered: (right|wrong)|You didn't know)$/);
    for (const label of Object.values(OUTCOME_LABELS)) assert.ok(!text.includes(label), `"${label}" leaked into "${text}"`);
  }
  // Learner pages ask for the message; reviewer pages do not.
  assert.match(read("src/components/attempts/attempt-history.tsx"), /comments=\{latestReview\.comments\} renderComments=\{renderFeedback\} learnerMessage \/>/);
  assert.match(read("src/app/study/progress/page.tsx"), /learnerMessage \/>/);
  assert.match(read("src/components/attempts/progress-table.tsx"), /LEARNER_OUTCOME_MESSAGE\[row\.outcome\]/);
  assert.match(read("src/app/study/placement/page.tsx"), /result\.kind === "label" && result\.message/);
  for (const file of ["src/app/study/review/[attemptId]/page.tsx", "src/components/placement/placement-attempt-review.tsx"]) {
    assert.doesNotMatch(read(file), /learnerMessage/, file);
  }
});

test("outcome labels: Lauren's placement view still never shows notes or private fields", () => {
  const page = read("src/app/study/placement/page.tsx");
  assert.doesNotMatch(page, /comments|ReviewResultPanel|answer-keys|descriptors|teaching|model_answer|modelAnswer|correctOption/);
});

test("outcome labels: exports use the new words; placement counts use stored categories, not words", () => {
  const { course } = validateCourse(courseContent);
  const attempts: ExportAttempt[] = (["clear", "developing", "revisit", "not_assessed"] as const).map((outcome, index) => ({
    id: `a${index}`, questionId: `intro-q${index + 2}`, attemptNumber: 1, submittedAt: "2026-12-02T09:00:00Z",
    answer: { text: "x", parts: { a: "x", b: "x", c: "x" } }, assistance: "I", unclearWords: "",
    reviews: [{ id: `r${index}`, reviewerName: "David", outcome, comments: null, reviewedAt: "2026-12-02T10:00:00Z" }], images: [],
  }));
  const markdown = buildExportMarkdown({ unit: course.units[0], learnerLabel: "Lauren", attempts, exportedAt: new Date("2026-12-02T12:00:00Z"), timeZone: "Asia/Kuala_Lumpur", imagesIncluded: false });
  for (const label of ["Correct", "Incomplete, needs more", "Incorrect, needs restudy", "Not graded, not applicable"]) assert.match(markdown, new RegExp(`Review outcome: ${label}`));
  assert.doesNotMatch(markdown, /Review outcome: (Clear|Developing|Revisit|Not assessed)\b/);
  const row = (category: PlacementExportRow["category"]): PlacementExportRow => ({
    chapter: 1, questionId: "pt-ch01-q01", questionText: "q", tier: "core", type: category === "correct" || category === "incorrect" ? "multiple_choice" : "written",
    firstPrinciples: false, skill: "recall", syllabusRef: "1.1", answer: "x", result: RESULT_LABEL[category], category, released: true,
    overriddenKey: null, correctOption: null, modelAnswer: "m", keyPoints: ["k"], teachingNote: "t",
  });
  // A written "Correct" (clear) must not be counted as a multiple-choice "correct".
  const text = placementMarkdown([row("correct"), row("clear"), row("revisit"), row("dont_know")], new Map([[1, "Characteristics and classification of living organisms"]]));
  assert.match(text, /Multiple choice \(1\): 1 correct · 0 incorrect · 0 I don't know/);
  assert.match(text, /Written \(3\): 1 Correct · 0 Incomplete, needs more · 1 Incorrect, needs restudy · 0 Not graded, not applicable · 1 I don't know/);
  assert.match(text, /\| Correct \| yes \|/);
  assert.match(text, /\| Incorrect, needs restudy \| yes \|/);
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

test("outcome labels: the old display words no longer appear anywhere in the app", () => {
  for (const file of walk("src")) {
    const text = read(file);
    assert.doesNotMatch(text, /["'>]\s*(Clear|Developing|Revisit|Not assessed)\s*[:"'<]/, file);
    assert.doesNotMatch(text, /label: "(Clear|Developing|Revisit|Not assessed)"/, file);
  }
});
