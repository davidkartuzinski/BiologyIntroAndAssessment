/**
 * Pure Placement Test tracking rules: which list each answer belongs to
 * (To review / Graded / Not answered), graded filters and sorting, the
 * learner's per-question state, and "new until marked read". No I/O.
 *
 * Every list is derived from the latest state, so an answer is in exactly one.
 * Learner helpers here never take an answer key, so nothing private can reach
 * her through them.
 */
import { DONT_KNOW, latestOutcome, resultVisible, type PlacementAnswer, type ReviewOutcomeValue, type VisibilityEvent } from "./logic.ts";
import type { QuestionType } from "./format.ts";

// ---------- Read marks ----------

export type ReadKind = "answer" | "result" | "reply";
export type ReadState = "read" | "unread";
export type ReadMark = { kind: ReadKind; itemId: string; state: ReadState; createdAt: string };

export const markKey = (kind: ReadKind, itemId: string) => `${kind}:${itemId}`;

/** Latest mark per item (append-only history: the latest row wins). */
export function latestMarks(rows: ReadMark[]): Map<string, ReadState> {
  const ordered = [...rows].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const map = new Map<string, ReadState>();
  for (const row of ordered) map.set(markKey(row.kind, row.itemId), row.state);
  return map;
}

/**
 * Whether an item is new for this person. A mark (read/unread) decides; with
 * no mark, the older record (feedback_views or reply_reads) decides, so things
 * seen before Mark as read existed stay read. Opening or viewing never changes it.
 */
export function isNewItem(marks: Map<string, ReadState>, kind: ReadKind, itemId: string, readBefore = false): boolean {
  const mark = marks.get(markKey(kind, itemId));
  return mark ? mark === "unread" : !readBefore;
}

/**
 * Read point of one Placement Test thread: the later of the old reply_reads
 * marker and the newest reply this person marked read. Replies from the
 * other person after it are new, so a new reply makes the thread new again.
 */
export function threadReadPoint(
  legacy: string | undefined,
  replies: { id: string; createdAt: string }[],
  marks: Map<string, ReadState>,
): string | undefined {
  let point = legacy ? Date.parse(legacy) : -Infinity;
  for (const reply of replies) {
    if (marks.get(markKey("reply", reply.id)) === "read") point = Math.max(point, Date.parse(reply.createdAt));
  }
  return Number.isFinite(point) ? new Date(point).toISOString() : undefined;
}

// ---------- Reviewer lists ----------

type Attempt = {
  id: string;
  questionId: string;
  attemptNumber: number;
  submittedAt: string;
  answer: PlacementAnswer;
  humanReviews: { id: string; outcome: ReviewOutcomeValue; reviewedAt: string }[];
};
type Question = { id: string; chapter: number; position: number; type: QuestionType };

export type ReviewerList = "to_review" | "graded" | "not_answered";

const newestReview = (attempt: Attempt) => [...attempt.humanReviews].sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))[0] ?? null;

/**
 * The one list an answer belongs to, from its latest attempt:
 * no attempt → Not answered; no review → To review; reviewed → Graded,
 * unless David reopened the chapter after that review (the answer was
 * submitted before the reopen), which puts it back in To review.
 * A new attempt has no review yet, so a re-answer is always To review.
 */
export function reviewerListOf(attempt: Attempt | undefined, reopenedAt: string | null): ReviewerList {
  if (!attempt) return "not_answered";
  const review = newestReview(attempt);
  if (!review) return "to_review";
  if (reopenedAt && Date.parse(reopenedAt) > Date.parse(review.reviewedAt) && Date.parse(reopenedAt) > Date.parse(attempt.submittedAt)) return "to_review";
  return "graded";
}

export type GradedCategory = "correct" | "incorrect" | "incomplete" | "dont_know" | "not_graded";
export type GradedFilter = "all" | GradedCategory | "withdrawn";
export const GRADED_FILTERS: { id: GradedFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "correct", label: "Correct" },
  { id: "incorrect", label: "Incorrect" },
  { id: "incomplete", label: "Incomplete, needs more" },
  { id: "dont_know", label: "I don't know" },
  { id: "withdrawn", label: "Withdrawn" },
];

/** Category for the Graded filters. "Restudy needed" counts as Incorrect. */
export function gradedCategory(type: QuestionType, attempt: Attempt): GradedCategory {
  if (attempt.answer.choice === DONT_KNOW) return "dont_know";
  const outcome = latestOutcome(attempt);
  if (type === "multiple_choice") return outcome === "clear" ? "correct" : outcome === "not_assessed" ? "dont_know" : "incorrect";
  if (outcome === "clear") return "correct";
  if (outcome === "developing") return "incomplete";
  if (outcome === "revisit") return "incorrect";
  return "not_graded";
}

export type TrackedItem<Q extends Question, A extends Attempt> = {
  question: Q;
  attempt: A;
  list: Exclude<ReviewerList, "not_answered">;
  /** Reopened after the review: back in To review without a new answer yet. */
  reopened: boolean;
  category: GradedCategory | null;
  withdrawn: boolean;
  gradedAt: string | null;
  isNew: boolean;
};

export type ReviewerLists<Q extends Question, A extends Attempt> = {
  toReview: TrackedItem<Q, A>[];
  graded: TrackedItem<Q, A>[];
  notAnswered: Q[];
};

const byQuestionOrder = (a: Question, b: Question) => a.chapter - b.chapter || a.position - b.position;

/**
 * Builds the three lists for one learner. To review is oldest submission
 * first (tie-break: chapter, then question position); Graded and Not answered
 * are in question order.
 */
export function buildReviewerLists<Q extends Question, A extends Attempt>(input: {
  questions: Q[];
  latest: Map<string, A>;
  reopenedAt: (chapter: number) => string | null;
  events: Map<string, VisibilityEvent[]>;
  marks: Map<string, ReadState>;
}): ReviewerLists<Q, A> {
  const toReview: TrackedItem<Q, A>[] = [];
  const graded: TrackedItem<Q, A>[] = [];
  const notAnswered: Q[] = [];
  for (const question of [...input.questions].sort(byQuestionOrder)) {
    const attempt = input.latest.get(question.id);
    const list = reviewerListOf(attempt, input.reopenedAt(question.chapter));
    if (!attempt || list === "not_answered") {
      notAnswered.push(question);
      continue;
    }
    const reviewed = attempt.humanReviews.length > 0;
    const item: TrackedItem<Q, A> = {
      question,
      attempt,
      list,
      reopened: list === "to_review" && reviewed,
      category: list === "graded" ? gradedCategory(question.type, attempt) : null,
      withdrawn: reviewed && !resultVisible(attempt.humanReviews, input.events.get(attempt.id) ?? []),
      gradedAt: newestReview(attempt)?.reviewedAt ?? null,
      // Only answers waiting for review can be a "new answer" for David.
      isNew: list === "to_review" && isNewItem(input.marks, "answer", attempt.id),
    };
    (list === "graded" ? graded : toReview).push(item);
  }
  toReview.sort((a, b) => Date.parse(a.attempt.submittedAt) - Date.parse(b.attempt.submittedAt) || byQuestionOrder(a.question, b.question));
  return { toReview, graded, notAnswered };
}

export function matchesGradedFilter(item: { category: GradedCategory | null; withdrawn: boolean }, filter: GradedFilter) {
  if (filter === "all") return true;
  if (filter === "withdrawn") return item.withdrawn;
  return item.category === filter;
}

export function gradedCounts(items: { category: GradedCategory | null; withdrawn: boolean }[]): Record<GradedFilter, number> {
  return Object.fromEntries(GRADED_FILTERS.map(({ id }) => [id, items.filter((item) => matchesGradedFilter(item, id)).length])) as Record<GradedFilter, number>;
}

export type GradedSort = "question" | "graded";

/** Question order (default) or most recently graded first. */
export function sortGraded<T extends { question: Question; gradedAt: string | null }>(items: T[], sort: GradedSort): T[] {
  const copy = [...items];
  if (sort === "graded") return copy.sort((a, b) => (b.gradedAt ?? "").localeCompare(a.gradedAt ?? "") || byQuestionOrder(a.question, b.question));
  return copy.sort((a, b) => byQuestionOrder(a.question, b.question));
}

// ---------- List state in the URL ----------

/** Cookie holding David's last list choice on Placement Results (the query string only). */
export const REVIEW_VIEW_COOKIE = "pt-review-view";

export type ReviewerView = { list: "to_review" | "graded" | "not_answered" | "replies"; filter: GradedFilter; sort: GradedSort; learner: string | null };
const LISTS = ["to_review", "graded", "not_answered", "replies"] as const;

/** Reads the reviewer's list choice from the URL (or the remembered value); unknown values fall back to defaults. */
export function parseReviewerView(params: Record<string, string | string[] | undefined>): ReviewerView {
  const one = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const list = one("list");
  const filter = one("filter");
  const sort = one("sort");
  const learner = one("learner");
  return {
    list: (LISTS as readonly string[]).includes(list ?? "") ? (list as ReviewerView["list"]) : "to_review",
    filter: GRADED_FILTERS.some((entry) => entry.id === filter) ? (filter as GradedFilter) : "all",
    sort: sort === "graded" ? "graded" : "question",
    learner: learner && /^[A-Za-z0-9_]{1,64}$/.test(learner) ? learner : null,
  };
}

export function reviewerViewQuery(view: ReviewerView) {
  const params = new URLSearchParams({ list: view.list });
  if (view.list === "graded") {
    params.set("filter", view.filter);
    params.set("sort", view.sort);
  }
  if (view.learner) params.set("learner", view.learner);
  return params.toString();
}

// ---------- Learner side ----------

export type LearnerQuestionState = "not_answered" | "waiting" | "graded";
export const LEARNER_STATE_LABEL: Record<LearnerQuestionState, string> = {
  not_answered: "Not answered",
  waiting: "Submitted, waiting for David",
  graded: "Graded",
};

/** Her view of one question: a visible result = Graded; a submitted (locked) answer = Waiting; otherwise Not answered. */
export function learnerQuestionState(resultIsVisible: boolean, locked: boolean): LearnerQuestionState {
  if (resultIsVisible) return "graded";
  return locked ? "waiting" : "not_answered";
}

export type LearnerFilter = "all" | "new" | "graded" | "waiting";
export const LEARNER_FILTERS: { id: LearnerFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "new", label: "New" },
  { id: "graded", label: "Graded" },
  { id: "waiting", label: "Waiting" },
];

export function parseLearnerFilter(value: string | string[] | undefined): LearnerFilter {
  const one = Array.isArray(value) ? value[0] : value;
  return LEARNER_FILTERS.some((entry) => entry.id === one) ? (one as LearnerFilter) : "all";
}

export function matchesLearnerFilter(state: LearnerQuestionState, isNew: boolean, filter: LearnerFilter) {
  if (filter === "all") return true;
  if (filter === "new") return isNew;
  return state === filter;
}
