import Link from "next/link";
import { cookies } from "next/headers";
import { DESCRIPTOR_LABELS } from "@/lib/attempts/logic";
import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { PlacementImage } from "@/components/placement/placement-image";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { MarkReadButton } from "@/components/placement/mark-read-button";
import { RememberView } from "@/components/placement/remember-view";
import { ChapterVisibilityButton, ConfirmMatchesButton, ReopenButton, ResultVisibilityButton } from "@/components/placement/review-buttons";
import { ReplyThread } from "@/components/replies/reply-thread";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { StoreError, learnerDisplayName, reviewQueue, reviewableLearners, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import { testAccountIds } from "@/lib/auth/test-accounts";
import { requireRole } from "@/lib/auth/viewer";
import { getCourse } from "@/lib/content";
import { answerKeys } from "@/lib/placement/answer-keys";
import {
  RESULT_LABEL,
  answerLocked,
  confirmableMatches,
  describeAnswer,
  keyMatch,
  overriddenKey,
  resultVisible,
  reviewerResult,
  summarise,
  type AnswerKey,
  type ReviewerQuestion,
} from "@/lib/placement/logic";
import { reviewerTracking } from "@/lib/placement/reviewer-tracking";
import { imageLinks, imagePathsOf, learnerVisibleChapters, reviewerQuestions } from "@/lib/placement/store";
import {
  GRADED_FILTERS,
  REVIEW_VIEW_COOKIE,
  gradedCounts,
  matchesGradedFilter,
  parseReviewerView,
  reviewerViewQuery,
  sortGraded,
  type ReviewerView,
  type TrackedItem,
} from "@/lib/placement/tracking";
import { buildThreadView } from "@/lib/replies/logic";

const TYPE_LABEL: Record<ReviewerQuestion["type"], string> = {
  definition: "Definition",
  multiple_choice: "Multiple choice",
  written: "Written",
  first_principles: "First principles",
  imagine_use: "Imagine use",
};
const HINT: Record<ReturnType<typeof keyMatch>, string> = {
  matches: "Matches the key",
  "does-not-match": "Does not match the key",
  "didnt-know": "Chose “I don't know”",
  "no-answer": "No choice",
};
const LIST_LABEL: Record<ReviewerView["list"], string> = { to_review: "To review", graded: "Graded", not_answered: "Not answered", replies: "Replies" };

type Item = TrackedItem<ReviewerQuestion, AttemptSummary>;

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

/**
 * David's Placement Results. Each answer is in exactly one list, from its
 * latest state: To review (oldest first), Graded, or Not answered. Placement
 * threads with new messages are in Replies. "New" stays until he presses
 * Mark as read. Reviewer only.
 */
export default async function PlacementResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireRole("reviewer");
  const params = await searchParams;
  // Returning without a list in the link: use the list he last had open.
  const remembered = params.list ? null : (await cookies()).get(REVIEW_VIEW_COOKIE)?.value;
  const view = parseReviewerView(remembered ? Object.fromEntries(new URLSearchParams(safeDecode(remembered))) : params);
  const topics = getCourse().syllabusTopics;

  let problem: string | null = null;
  let questions: ReviewerQuestion[] | null = null;
  let keys = new Map<string, AnswerKey>();
  let learners: { id: string; name: string; test: boolean }[] = [];
  let current: (typeof learners)[number] | null = null;
  let tracking: Awaited<ReturnType<typeof reviewerTracking>> | null = null;
  let open = new Set<number>();
  try {
    questions = await reviewerQuestions(viewer);
    if (questions) {
      keys = await answerKeys(viewer, questions.map((question) => ({ id: question.id, version: question.version })));
      const [ids, all] = await Promise.all([reviewableLearners(viewer.userId), reviewQueue(viewer.userId)]);
      const tests = await testAccountIds(ids);
      learners = await Promise.all(ids.map(async (id) => ({ id, name: await learnerDisplayName(id), test: tests.has(id) })));
      learners.sort((a, b) => Number(a.test) - Number(b.test)); // real learners first
      current = learners.find((learner) => learner.id === view.learner) ?? learners[0] ?? null;
      if (current) {
        [tracking, open] = await Promise.all([reviewerTracking(viewer, current.id, questions, all), learnerVisibleChapters(viewer, current.id)]);
      }
    }
  } catch (error) {
    problem = error instanceof StoreError ? error.message : "Placement results could not be loaded.";
  }
  const all = questions ?? [];
  const urls = await imageLinks(imagePathsOf(all)).catch(() => new Map<string, string>());
  const learner = current;
  const lists = tracking?.lists ?? { toReview: [], graded: [], notAnswered: [] };
  const href = (next: Partial<ReviewerView>) => `/study/review/placement?${reviewerViewQuery({ ...view, learner: learner?.id ?? null, ...next })}`;

  // Replies: Placement threads with messages from her that are not marked read.
  const replyQuestions = all.filter((question) => tracking?.unreadThreads.has(question.id));
  const names = tracking?.threads && learner ? await reviewerNames(tracking.threads.replies.map((reply) => reply.senderId).filter((id) => id !== learner.id)) : new Map<string, string>();
  const threadFor = (question: ReviewerQuestion) =>
    tracking?.threads && learner
      ? buildThreadView(
          tracking.threads.replies.filter((reply) => reply.questionId === question.id),
          viewer.userId,
          tracking.threads.reads.get(question.id),
          new Map([...names, [learner.id, learner.name] as const]),
          new Map(tracking.attempts.filter((attempt) => attempt.questionId === question.id).map((attempt) => [attempt.id, attempt.attemptNumber])),
        )
      : null;
  const unreadReplyIds = replyQuestions.flatMap((question) => (threadFor(question)?.items ?? []).filter((item) => item.isNew).map((item) => ({ kind: "reply" as const, itemId: item.id })));

  const counts: Record<ReviewerView["list"], number> = {
    to_review: lists.toReview.length,
    graded: lists.graded.length,
    not_answered: lists.notAnswered.length,
    replies: replyQuestions.length,
  };
  const newAnswers = lists.toReview.filter((item) => item.isNew);
  const gradedTally = gradedCounts(lists.graded);
  const gradedShown = sortGraded(lists.graded.filter((item) => matchesGradedFilter(item, view.filter)), view.sort);

  const card = (item: Item) => {
    const { question, attempt } = item;
    const key = keys.get(question.id);
    const visible = resultVisible(attempt.humanReviews, tracking?.events.get(attempt.id) ?? []);
    const override = overriddenKey(question.type, attempt, key);
    return (
      <li key={question.id} className={`space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs ${item.isNew ? `${NEW_OUTLINE} font-medium` : ""}`}>
        <div className="flex flex-wrap items-center gap-2.5">
          {item.isNew ? <NewLabel>{attempt.attemptNumber > 1 ? `Revised answer · attempt ${attempt.attemptNumber}` : "New answer"}</NewLabel> : null}
          {item.reopened ? <Badge variant="warning">Reopened after grading — waiting for a new answer or a new grade</Badge> : null}
          {item.list === "to_review" && learner ? (
            <MarkReadButton learnerId={learner.id} items={[{ kind: "answer", itemId: attempt.id }]} state={item.isNew ? "read" : "unread"} />
          ) : null}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-normal text-muted-foreground">
          <span className="font-semibold text-foreground">Ch {question.chapter} · Q{question.position}</span>
          <span className="font-mono">{question.id}</span>
          <span>{TYPE_LABEL[question.type]}</span>
          <span>Tier: {question.tier}</span>
          <span>Skill: {question.skill}</span>
          <span className="font-mono">Syllabus {question.syllabusRef}</span>
          <span>Submitted {new Date(attempt.submittedAt).toLocaleString()} · attempt {attempt.attemptNumber}</span>
          {item.gradedAt && item.list === "graded" ? <span>Graded {new Date(item.gradedAt).toLocaleString()}</span> : null}
        </p>
        <p className="max-w-[66ch] whitespace-pre-wrap font-normal">{question.prompt}</p>
        {question.image ? <PlacementImage image={question.image} url={urls.get(question.image.path)} /> : null}
        {question.type === "multiple_choice" ? (
          <ul className="space-y-1.5 text-sm font-normal">
            {(question.options ?? []).map((option) => (
              <li key={option.id} className={option.id === key?.correctOption ? "font-semibold text-success-foreground" : undefined}>
                {option.id}) {option.text ?? "(picture)"} {option.id === key?.correctOption ? "✓ correct" : ""}
                {option.image ? <PlacementImage image={option.image} url={urls.get(option.image.path)} small /> : null}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-sm font-normal">
          <span className="font-semibold">{learner?.name}&apos;s answer: </span>
          <span className="whitespace-pre-wrap">{describeAnswer(question, attempt.answer)}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2.5 text-sm font-normal">
          {question.type === "multiple_choice" ? <Badge variant="outline">{HINT[keyMatch(attempt.answer, key)]}</Badge> : null}
          <Badge variant="secondary">Result: {RESULT_LABEL[reviewerResult(question.type, attempt)]}</Badge>
          {override ? <Badge variant="warning">Overridden by David (key said {override})</Badge> : null}
          {attempt.humanReviews.length ? (
            <Badge variant={visible ? "success" : "warning"}>{visible ? `Visible to ${learner?.name}` : "Withdrawn — hidden"}</Badge>
          ) : (
            <Badge variant="outline">Hidden until reviewed</Badge>
          )}
          <Link href={`/study/review/${attempt.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
            {attempt.humanReviews.length ? "Change grade" : "Review this answer"}
          </Link>
        </div>
        {attempt.humanReviews.length ? <ResultVisibilityButton attemptId={attempt.id} visible={visible} /> : null}
        {key ? (
          <details className="rounded-xl border border-warning-border bg-warning-surface/80 p-3.5 text-sm font-normal text-warning-foreground">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Private key — never shown to Lauren</summary>
            <div className="mt-2.5 space-y-1.5">
              <p><span className="font-semibold">Model answer:</span> {key.modelAnswer}</p>
              <p className="font-semibold">Key points:</p>
              <ul className="list-disc space-y-1 pl-6">{key.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
              {key.misconceptions.length ? (
                <>
                  <p className="font-semibold">Misconceptions:</p>
                  <ul className="list-disc space-y-1 pl-6">{key.misconceptions.map((entry) => <li key={entry}>{entry}</li>)}</ul>
                </>
              ) : null}
              <p><span className="font-semibold">{DESCRIPTOR_LABELS.clear}:</span> {key.descriptors.clear}</p>
              <p><span className="font-semibold">{DESCRIPTOR_LABELS.developing}:</span> {key.descriptors.developing}</p>
              <p><span className="font-semibold">{DESCRIPTOR_LABELS.revisit}:</span> {key.descriptors.revisit}</p>
              <p><span className="font-semibold">Teaching note:</span> {key.teachingNote}</p>
            </div>
          </details>
        ) : null}
      </li>
    );
  };

  return (
    <PageShell
      title="Placement Results"
      intro="Each answer is in one list: To review (oldest first), Graded, or Not answered. A result is visible to Lauren as soon as you grade it — only right / wrong / didn't know or your outcome label, never the key or your notes. You can withdraw any result. “New” stays until you press Mark as read."
    >
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/study/review" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Review queue</Link>
        <FreshOnShow label="Check for new submissions" />
      </div>
      {problem ? <Alert tone="error" role="alert">{problem}</Alert> : null}
      {!problem && questions === null ? <Alert tone="info" role="status">The placement test is not set up yet (migration 0008).</Alert> : null}
      {questions && learners.length === 0 ? <p className="text-muted-foreground">No learners are assigned to you, or a learner has not allowed reviewer access.</p> : null}
      {learner ? (
        <>
          <RememberView query={reviewerViewQuery({ ...view, learner: learner.id })} />
          {learners.length > 1 ? (
            <nav aria-label="Learner" className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">Learner:</span>
              {learners.map((entry) => (
                <Link
                  key={entry.id}
                  href={`/study/review/placement?${reviewerViewQuery({ ...view, learner: entry.id })}`}
                  aria-current={entry.id === learner.id ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 font-medium transition-colors ${entry.id === learner.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-primary-soft/60"}`}
                >
                  {entry.name}
                  {entry.test ? " (test account)" : ""}
                </Link>
              ))}
            </nav>
          ) : null}
          <h2 className="flex flex-wrap items-center gap-2.5 font-heading text-2xl font-semibold">
            {learner.name}
            {learner.test ? <Badge variant="warning">Test account — excluded from summaries and exports</Badge> : null}
          </h2>
          <nav aria-label="Lists" className="flex flex-wrap gap-2.5">
            {(Object.keys(LIST_LABEL) as ReviewerView["list"][]).map((list) => (
              <Link
                key={list}
                href={href({ list })}
                aria-current={view.list === list ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${view.list === list ? "border-primary bg-primary text-primary-foreground shadow-2xs" : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-primary-soft/60"}`}
              >
                {LIST_LABEL[list]} {counts[list]}
                {list === "to_review" && newAnswers.length ? ` · ${newAnswers.length} new` : ""}
              </Link>
            ))}
          </nav>

          {view.list === "to_review" ? (
            <section className="space-y-3" aria-label="To review">
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>Oldest submission first. Grading an answer moves it to Graded.</span>
                {newAnswers.length ? <MarkReadButton learnerId={learner.id} items={newAnswers.map((item) => ({ kind: "answer" as const, itemId: item.attempt.id }))} label="Mark all as read" /> : null}
              </div>
              {lists.toReview.length ? <ol className="space-y-4">{lists.toReview.map(card)}</ol> : <p className="text-muted-foreground">Nothing to review.</p>}
            </section>
          ) : null}

          {view.list === "graded" ? (
            <section className="space-y-3" aria-label="Graded">
              <nav aria-label="Filter" className="flex flex-wrap gap-2 text-sm">
                {GRADED_FILTERS.map((entry) => (
                  <Link
                    key={entry.id}
                    href={href({ filter: entry.id })}
                    aria-current={view.filter === entry.id ? "page" : undefined}
                    className={`inline-flex min-h-11 items-center rounded-full border px-4 py-2 font-medium transition-colors ${view.filter === entry.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-primary-soft/60"}`}
                  >
                    {entry.label} {gradedTally[entry.id]}
                  </Link>
                ))}
              </nav>
              <p className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span>Sort:</span>
                <Link href={href({ sort: "question" })} aria-current={view.sort === "question" ? "page" : undefined} className={view.sort === "question" ? "inline-flex min-h-11 items-center font-semibold text-foreground" : "inline-flex min-h-11 items-center text-primary underline underline-offset-4"}>Question order</Link>
                <Link href={href({ sort: "graded" })} aria-current={view.sort === "graded" ? "page" : undefined} className={view.sort === "graded" ? "inline-flex min-h-11 items-center font-semibold text-foreground" : "inline-flex min-h-11 items-center text-primary underline underline-offset-4"}>Recently graded first</Link>
              </p>
              {gradedShown.length ? <ol className="space-y-4">{gradedShown.map(card)}</ol> : <p className="text-muted-foreground">No graded answers{view.filter === "all" ? "" : " in this filter"}.</p>}
            </section>
          ) : null}

          {view.list === "not_answered" ? (
            <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs" aria-label="Not answered">
              <p className="text-sm text-muted-foreground">Questions {learner.name} has not submitted yet ({lists.notAnswered.length} of {all.length}).</p>
              <ul className="space-y-2">
                {topics.map((topic) => {
                  const missing = lists.notAnswered.filter((question) => question.chapter === topic.number);
                  if (missing.length === 0) return null;
                  return (
                    <li key={topic.number}>
                      <span className="font-semibold">Chapter {topic.number}</span>
                      {open.has(topic.number) ? "" : ` (hidden from ${learner.name})`}: {missing.map((question) => `Q${question.position}`).join(", ")}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {view.list === "replies" ? (
            <section className="space-y-4" aria-label="Replies">
              <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>Placement questions with messages from {learner.name} that you have not marked read.</span>
                {unreadReplyIds.length ? <MarkReadButton learnerId={learner.id} items={unreadReplyIds} label="Mark all as read" /> : null}
              </div>
              {replyQuestions.length === 0 ? <p className="text-muted-foreground">No new messages.</p> : null}
              {replyQuestions.map((question) => {
                const thread = threadFor(question);
                const attempt = tracking?.latest.get(question.id);
                return (
                  <article key={question.id} className={`space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs ${NEW_OUTLINE}`}>
                    <p className="flex flex-wrap items-center gap-2.5 font-semibold">
                      <NewLabel>New reply</NewLabel>
                      <span>Ch {question.chapter} · Q{question.position}</span>
                      {attempt ? <Link href={`/study/review/${attempt.id}`} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">Open the question</Link> : <span className="text-sm font-normal text-muted-foreground">(not answered yet)</span>}
                    </p>
                    <p className="whitespace-pre-wrap text-sm">{question.prompt}</p>
                    {thread ? (
                      <ReplyThread learnerId={learner.id} questionId={question.id} attemptId={attempt?.id ?? null} view={thread} label={`Message ${learner.name}`} intro={`${learner.name} sees what you write here straight away.`} />
                    ) : null}
                  </article>
                );
              })}
            </section>
          ) : null}

          <section className="space-y-3">
            <h2 className="font-heading text-2xl font-semibold">Chapters</h2>
            <ol className="space-y-3">
              {topics.map((topic) => {
                const inChapter = all.filter((question) => question.chapter === topic.number);
                if (inChapter.length === 0 || !tracking) return null;
                const state = tracking.states.get(topic.number) ?? { submitted: false, released: false, reopenedAt: null };
                const rows = inChapter.map((question) => ({ question, attempt: tracking.latest.get(question.id), result: reviewerResult(question.type, tracking.latest.get(question.id)), tier: question.tier, skill: question.skill }));
                const summary = summarise(rows);
                const confirmable = confirmableMatches(inChapter, tracking.latest, keys).length;
                const visibleCount = rows.filter((row) => row.attempt && resultVisible(row.attempt.humanReviews, tracking.events.get(row.attempt.id) ?? [])).length;
                const submittedCount = rows.filter((row) => answerLocked(state.submitted, row.attempt?.submittedAt, state.reopenedAt)).length;
                const toReview = lists.toReview.filter((item) => item.question.chapter === topic.number).length;
                const counts = (entry: ReturnType<typeof summarise>["all"]) =>
                  `${entry.correct} correct · ${entry.incorrect} incorrect · ${entry.dontKnow} I don't know · ${entry.written} written reviewed · ${entry.notReviewed} to review · ${entry.notAnswered} not answered`;
                return (
                  <li key={topic.number}>
                    <details className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
                      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2.5">
                        <span className="flex flex-wrap items-center gap-2.5 font-semibold">
                          <span>{topic.number}. {topic.title}</span>
                          <Badge variant={open.has(topic.number) ? "success" : "outline"}>
                            {open.has(topic.number) ? `Visible to ${learner.name}` : `Hidden from ${learner.name}`}
                          </Badge>
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {submittedCount} of {rows.length} submitted{state.submitted ? " · chapter submitted" : state.reopenedAt ? " · reopened" : ""}
                          {` · ${toReview} to review · ${visibleCount} of ${rows.length} results visible to ${learner.name}`}
                        </span>
                      </summary>
                      <div className="mt-4 space-y-4">
                        {learner.test ? null : (
                          <div className="space-y-1.5 text-sm">
                            <p className="font-semibold text-foreground">{counts(summary.all)}</p>
                            {summary.byTier.map((entry) => <p key={entry.tier}>{entry.tier === "core" ? "Core" : "Supplement"}: {counts(entry)}</p>)}
                            <p className="text-muted-foreground">By skill: {summary.bySkill.map((entry) => `${entry.skill} ${entry.correct}/${entry.total} correct, ${entry.dontKnow} didn't know`).join(" · ")}</p>
                          </div>
                        )}
                        <div className="flex flex-wrap items-start gap-3">
                          <ChapterVisibilityButton learnerId={learner.id} learnerName={learner.name} chapter={topic.number} visible={open.has(topic.number)} />
                          {confirmable ? <ConfirmMatchesButton learnerId={learner.id} chapter={topic.number} count={confirmable} /> : null}
                          {submittedCount > 0 ? <ReopenButton learnerId={learner.id} chapter={topic.number} /> : null}
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      ) : null}
    </PageShell>
  );
}
