/**
 * Pure Placement Test rules: answers, chapter status, results, the "confirm
 * all that match the key" selection, summaries and export rows. No I/O.
 *
 * Learner-facing helpers here never take an answer key as input, so the
 * correct option, model answer, key points, misconceptions, descriptors and
 * teaching note cannot reach the learner through them.
 */
import type { QuestionType, Skill, Tier } from "./format.ts";
import { LEARNER_OUTCOME_MESSAGE, OUTCOME_LABELS } from "../attempts/logic.ts";

export const DONT_KNOW = "dont-know";
export const MAX_PLACEMENT_ANSWER = 5000;

export const isPlacementQuestionId = (id: string) => id.startsWith("pt-");

/** Friendly section headings on the learner's page, in display order. */
export const SECTION_HEADINGS: { type: QuestionType; heading: string }[] = [
  { type: "definition", heading: "Words to explain" },
  { type: "multiple_choice", heading: "Quick questions" },
  { type: "written", heading: "In your own words" },
  { type: "first_principles", heading: "Thinking it through" },
  { type: "imagine_use", heading: "Where might this help you?" },
];

/**
 * Groups questions under the type headings, in heading order ("Where might
 * this help you?" last), keeping file order within each group. Empty groups
 * are left out.
 */
export function groupBySection<T extends { type: QuestionType }>(questions: T[]) {
  return SECTION_HEADINGS.map(({ type, heading }) => ({ type, heading, questions: questions.filter((question) => question.type === type) })).filter(
    (group) => group.questions.length > 0,
  );
}

export type StoredImage = { path: string; alt: string; credit: { original: true } | { title: string; author?: string; source_url: string; licence: string } | null };

/** What the learner's page may know about a question. No tier, skill, first_principles, syllabus_ref or key. */
export type LearnerQuestion = {
  id: string;
  version: number;
  chapter: number;
  position: number;
  type: QuestionType;
  prompt: string;
  image: StoredImage | null;
  options: { id: string; text: string | null; image: StoredImage | null }[] | null;
  parts: { id: string; label: string; prompt: string }[];
  allowDontKnow: boolean;
};

/** Reviewer view adds the labels David sees. */
export type ReviewerQuestion = LearnerQuestion & { tier: Tier; skill: Skill; firstPrinciples: boolean; syllabusRef: string };

export type AnswerKey = {
  correctOption: string | null;
  modelAnswer: string;
  keyPoints: string[];
  misconceptions: string[];
  descriptors: { clear: string; developing: string; revisit: string };
  teachingNote: string;
};

export type PlacementAnswer = { text: string; parts: Record<string, string>; choice?: string };

/** Validates and tidies a placement answer for its question. */
export function normalisePlacementAnswer(raw: { text?: unknown; parts?: unknown; choice?: unknown }, question: LearnerQuestion): { ok: true; answer: PlacementAnswer } | { ok: false; message: string } {
  const choice = typeof raw.choice === "string" ? raw.choice : "";
  if (choice === DONT_KNOW) {
    if (!question.allowDontKnow) return { ok: false, message: "“I don't know” is not available for this question." };
    return { ok: true, answer: { text: "", parts: {}, choice: DONT_KNOW } };
  }
  if (question.type === "multiple_choice") {
    if (!choice) return { ok: true, answer: { text: "", parts: {} } }; // nothing chosen yet
    if (!question.options?.some((option) => option.id === choice)) return { ok: false, message: "Choose one of the options." };
    return { ok: true, answer: { text: "", parts: {}, choice } };
  }
  const text = typeof raw.text === "string" ? raw.text.trim() : "";
  const partsIn = raw.parts && typeof raw.parts === "object" ? (raw.parts as Record<string, unknown>) : {};
  const parts: Record<string, string> = {};
  for (const part of question.parts) parts[part.id] = typeof partsIn[part.id] === "string" ? (partsIn[part.id] as string).trim() : "";
  if ([text, ...Object.values(parts)].some((value) => value.length > MAX_PLACEMENT_ANSWER)) {
    return { ok: false, message: `Each answer box is limited to ${MAX_PLACEMENT_ANSWER} characters.` };
  }
  return { ok: true, answer: question.parts.length ? { text: "", parts } : { text, parts: {} } };
}

/** An answer counts once something is chosen or written, or "I don't know" is chosen. */
export function isAnswered(answer: PlacementAnswer | undefined, question: Pick<LearnerQuestion, "parts">) {
  if (!answer) return false;
  if (answer.choice) return true;
  return question.parts.length ? Object.values(answer.parts ?? {}).some(Boolean) : Boolean(answer.text);
}

export function sameAnswer(a: PlacementAnswer | undefined, b: PlacementAnswer | undefined) {
  const norm = (answer: PlacementAnswer | undefined) => JSON.stringify({ text: answer?.text ?? "", parts: Object.entries(answer?.parts ?? {}).sort(), choice: answer?.choice ?? null });
  return norm(a) === norm(b);
}

type Event = { event: "submitted" | "reopened"; createdAt: string };
type Release = { released: boolean; changedAt: string };

const latest = <T>(rows: T[], at: (row: T) => string) => [...rows].sort((a, b) => Date.parse(at(b)) - Date.parse(at(a)))[0];

/** Locked when the latest chapter event is "submitted". */
export const isChapterSubmitted = (events: Event[]) => latest(events, (row) => row.createdAt)?.event === "submitted";

/** When the reviewer last reopened the chapter, or null. */
export const lastReopenedAt = (events: Event[]) => latest(events.filter((row) => row.event === "reopened"), (row) => row.createdAt)?.createdAt ?? null;

/**
 * Whether one answer is final. Each answer is submitted on its own and is then
 * locked, as is everything once the whole chapter is submitted. Reopening the
 * chapter unlocks every answer submitted before the reopen.
 */
export function answerLocked(chapterSubmitted: boolean, submittedAt: string | undefined, reopenedAt: string | null): boolean {
  if (chapterSubmitted) return true;
  if (!submittedAt) return false;
  return !reopenedAt || Date.parse(submittedAt) > Date.parse(reopenedAt);
}
/**
 * Chapter-level release (0008). Kept for its history only: since 0009 results
 * are released per question (see resultVisible), and this no longer decides
 * what the learner sees.
 */
export const isChapterReleased = (releases: Release[]) => latest(releases, (row) => row.changedAt)?.released === true;

/**
 * Chapters a learner may see (0010): the latest row per chapter wins, and a
 * chapter with no row is hidden. Switching off adds a row; nothing is edited.
 */
export function visibleChapters(rows: { chapter: number; visible: boolean; changedAt: string }[]): Set<number> {
  const latestByChapter = new Map<number, { visible: boolean; at: number }>();
  for (const row of rows) {
    const at = Date.parse(row.changedAt);
    const current = latestByChapter.get(row.chapter);
    if (!current || at >= current.at) latestByChapter.set(row.chapter, { visible: row.visible, at });
  }
  return new Set([...latestByChapter].filter(([, entry]) => entry.visible).map(([chapter]) => chapter));
}

export type VisibilityEvent = { event: "withdrawn" | "shown"; changedAt: string };

/**
 * Whether the learner sees the result of her latest attempt on a question:
 * as soon as David has saved a review of that one answer — even mid-chapter,
 * with other answers still ungraded. Each review counts as "shown"; David can
 * withdraw it (and show it again) with append-only events (0009). The latest
 * of all of these wins. (Hidden chapters, 0010, are filtered out before this.)
 */
export function resultVisible(reviews: { reviewedAt: string }[], events: VisibilityEvent[]): boolean {
  if (reviews.length === 0) return false;
  const timeline = [
    ...reviews.map((review) => ({ at: Date.parse(review.reviewedAt), shown: true })),
    ...events.map((entry) => ({ at: Date.parse(entry.changedAt), shown: entry.event === "shown" })),
  ].sort((a, b) => a.at - b.at);
  return timeline[timeline.length - 1].shown;
}

export type ChapterStatus =
  | { kind: "unavailable" }
  | { kind: "not-started"; total: number }
  | { kind: "in-progress"; submitted: number; total: number; available: number }
  | { kind: "submitted"; total: number }
  | { kind: "partial"; available: number; total: number }
  | { kind: "results"; total: number };

/**
 * The learner's status for one chapter: how many answers she has submitted
 * (each on its own), and how many results are visible to her.
 */
export function learnerChapterStatus(total: number, answered: number, submittedAnswers: number, chapterSubmitted: boolean, visibleResults: number): ChapterStatus {
  if (total === 0) return { kind: "unavailable" };
  if (visibleResults >= total) return { kind: "results", total };
  if (chapterSubmitted && visibleResults > 0) return { kind: "partial", available: visibleResults, total };
  if (chapterSubmitted) return { kind: "submitted", total };
  if (answered === 0 && submittedAnswers === 0) return { kind: "not-started", total };
  return { kind: "in-progress", submitted: submittedAnswers, total, available: visibleResults };
}

export function chapterStatusText(status: ChapterStatus) {
  switch (status.kind) {
    case "unavailable":
      return "Not available yet";
    case "not-started":
      return `Not started · ${status.total} question${status.total === 1 ? "" : "s"}`;
    case "in-progress":
      return `In progress · ${status.submitted} of ${status.total} submitted${status.available ? ` · ${status.available} result${status.available === 1 ? "" : "s"} available` : ""}`;
    case "submitted":
      return "Submitted · no results yet";
    case "partial":
      return `Submitted · ${status.available} of ${status.total} results available`;
    case "results":
      return "All results available";
  }
}

export type ReviewOutcomeValue = "clear" | "developing" | "revisit" | "not_assessed" | "reflection_noted";

/** How David's review records a multiple-choice result (existing outcome values, so the queue works unchanged). */
export const MC_OUTCOME = { correct: "clear", incorrect: "revisit", dont_know: "not_assessed" } as const;

export const OUTCOME_LABEL: Record<ReviewOutcomeValue, string> = OUTCOME_LABELS;

/**
 * What Lauren sees for one question once its result is visible — nothing else.
 * Multiple choice: right / wrong / didn't know (never the correct option).
 * Other types: David's outcome label only (never his private note).
 */
export type LearnerResult =
  | { kind: "mc"; result: "right" | "wrong" | "didnt-know" | "not-reviewed" }
  | { kind: "label"; label: string; message: string | null };

export function learnerResult(type: QuestionType, answer: PlacementAnswer | undefined, outcome: ReviewOutcomeValue | null): LearnerResult {
  if (type === "multiple_choice") {
    if (!outcome) return { kind: "mc", result: "not-reviewed" };
    if (answer?.choice === DONT_KNOW) return { kind: "mc", result: "didnt-know" };
    return { kind: "mc", result: outcome === "clear" ? "right" : "wrong" };
  }
  return { kind: "label", label: outcome ? OUTCOME_LABEL[outcome] : "Not yet reviewed", message: outcome ? (LEARNER_OUTCOME_MESSAGE[outcome] ?? null) : null };
}

export function learnerResultText(result: LearnerResult) {
  if (result.kind === "label") return result.label;
  return { right: "You answered: right", wrong: "You answered: wrong", "didnt-know": "You didn't know", "not-reviewed": "Not yet reviewed" }[result.result];
}

/** Reviewer hint for a multiple-choice answer. */
export function keyMatch(answer: PlacementAnswer | undefined, key: AnswerKey | undefined): "matches" | "does-not-match" | "didnt-know" | "no-answer" {
  if (!answer?.choice) return "no-answer";
  if (answer.choice === DONT_KNOW) return "didnt-know";
  return key?.correctOption && answer.choice === key.correctOption ? "matches" : "does-not-match";
}

type AttemptLike = { id: string; questionId: string; attemptNumber: number; answer: PlacementAnswer; humanReviews: { outcome: ReviewOutcomeValue; reviewedAt: string }[] };

export function latestAttemptByQuestion<T extends AttemptLike>(attempts: T[]) {
  const map = new Map<string, T>();
  for (const attempt of attempts) {
    const current = map.get(attempt.questionId);
    if (!current || attempt.attemptNumber > current.attemptNumber) map.set(attempt.questionId, attempt);
  }
  return map;
}

export const latestOutcome = (attempt: AttemptLike | undefined): ReviewOutcomeValue | null =>
  attempt ? ([...attempt.humanReviews].sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))[0]?.outcome ?? null) : null;

/**
 * Attempts the "Confirm all that match the key" button would confirm:
 * multiple choice, latest attempt, not yet reviewed, and the chosen option
 * equals the key. Mismatches and "I don't know" are left for individual review.
 */
export function confirmableMatches<T extends AttemptLike>(questions: Pick<ReviewerQuestion, "id" | "type">[], latestByQuestion: Map<string, T>, keys: Map<string, AnswerKey>) {
  return questions.flatMap((question) => {
    if (question.type !== "multiple_choice") return [];
    const attempt = latestByQuestion.get(question.id);
    if (!attempt || latestOutcome(attempt)) return [];
    return keyMatch(attempt.answer, keys.get(question.id)) === "matches" ? [attempt] : [];
  });
}

export type ResultCategory = "correct" | "incorrect" | "dont_know" | "not_reviewed" | "not_answered" | ReviewOutcomeValue;

/** David's result for one question: confirmed MC result, "I don't know", or the written outcome. */
export function reviewerResult(type: QuestionType, attempt: AttemptLike | undefined): ResultCategory {
  if (!attempt) return "not_answered";
  if (attempt.answer.choice === DONT_KNOW) return "dont_know";
  const outcome = latestOutcome(attempt);
  if (!outcome) return "not_reviewed";
  if (type === "multiple_choice") return outcome === "clear" ? "correct" : "incorrect";
  return outcome;
}

export const RESULT_LABEL: Record<ResultCategory, string> = {
  correct: "Correct",
  incorrect: "Incorrect",
  dont_know: "I don't know",
  not_reviewed: "Not yet reviewed",
  not_answered: "Not answered",
  ...OUTCOME_LABEL,
};

/**
 * "Overridden by David": a multiple-choice answer (not "I don't know") that he
 * has reviewed, where his result differs from the key — the key matches but he
 * marked it Incorrect, or the key does not match but he marked it Correct.
 * Returns what the key said, or null when there is no override.
 */
export function overriddenKey(type: QuestionType, attempt: AttemptLike | undefined, key: AnswerKey | undefined): "correct" | "incorrect" | null {
  if (type !== "multiple_choice" || !attempt || !key?.correctOption) return null;
  const match = keyMatch(attempt.answer, key);
  if (match !== "matches" && match !== "does-not-match") return null; // no choice, or "I don't know"
  const outcome = latestOutcome(attempt);
  if (!outcome) return null; // not reviewed yet
  const davidSaysCorrect = outcome === "clear";
  const keySaysCorrect = match === "matches";
  return davidSaysCorrect === keySaysCorrect ? null : keySaysCorrect ? "correct" : "incorrect";
}

/** Counts for David's summary: right, wrong and "I don't know" kept separate. */
export function summarise(rows: { result: ResultCategory; tier: Tier; skill: Skill }[]) {
  const count = (filter: (row: (typeof rows)[number]) => boolean) => {
    const subset = rows.filter(filter);
    return {
      total: subset.length,
      correct: subset.filter((row) => row.result === "correct").length,
      incorrect: subset.filter((row) => row.result === "incorrect").length,
      dontKnow: subset.filter((row) => row.result === "dont_know").length,
      notReviewed: subset.filter((row) => row.result === "not_reviewed").length,
      notAnswered: subset.filter((row) => row.result === "not_answered").length,
      written: subset.filter((row) => ["clear", "developing", "revisit", "not_assessed"].includes(row.result)).length,
    };
  };
  const tiers = ["core", "supplement"] as const;
  const skills = [...new Set(rows.map((row) => row.skill))].sort();
  return {
    all: count(() => true),
    byTier: tiers.map((tier) => ({ tier, ...count((row) => row.tier === tier) })).filter((entry) => entry.total > 0),
    bySkill: skills.map((skill) => ({ skill, ...count((row) => row.skill === skill) })),
  };
}

/** Human-readable answer text (export and reviewer views). */
export function describeAnswer(question: Pick<LearnerQuestion, "type" | "options" | "parts">, answer: PlacementAnswer | undefined) {
  if (!answer) return "(not answered)";
  if (answer.choice === DONT_KNOW) return "I don't know";
  if (question.type === "multiple_choice") {
    const option = question.options?.find((candidate) => candidate.id === answer.choice);
    return option ? `${option.id}) ${option.text ?? "(picture)"}` : "(no choice)";
  }
  if (question.parts.length) return question.parts.map((part) => `${part.label}: ${answer.parts?.[part.id] || "(blank)"}`).join(" / ");
  return answer.text || "(blank)";
}

/** The question as text for the export: prompt, picture descriptions, parts and options. */
export function placementQuestionText(question: Pick<LearnerQuestion, "prompt" | "image" | "parts" | "options">) {
  return [
    question.prompt,
    question.image ? `[Picture: ${question.image.alt}]` : "",
    ...question.parts.map((part) => `${part.label}. ${part.prompt}`),
    ...(question.options ?? []).map((option) => [`${option.id})`, option.text, option.image ? `[Picture: ${option.image.alt}]` : null].filter(Boolean).join(" ")),
  ]
    .filter(Boolean)
    .join("\n");
}

export type PlacementExportRow = {
  chapter: number;
  questionId: string;
  /** Prompt with parts and options, so the export stands on its own. */
  questionText: string;
  tier: Tier;
  type: QuestionType;
  firstPrinciples: boolean;
  skill: Skill;
  syllabusRef: string;
  answer: string;
  /** Displayed result text (uses the current labels). */
  result: string;
  /** Stored category behind the text; counts use this, never the words. */
  category: ResultCategory;
  released: boolean;
  /** Multiple choice only: what the key said when David's result differs from it; null otherwise. */
  overriddenKey: "correct" | "incorrect" | null;
  // Private reviewer guidance (never learner-facing):
  correctOption: string | null;
  modelAnswer: string;
  keyPoints: string[];
  teachingNote: string;
};
