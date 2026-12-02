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
      <li key={question.id} className={`space-y-2 rounded-lg border p-3 ${item.isNew ? `${NEW_OUTLINE} font-medium` : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          {item.isNew ? <NewLabel>{attempt.attemptNumber > 1 ? `Revised answer · attempt ${attempt.attemptNumber}` : "New answer"}</NewLabel> : null}
          {item.reopened ? <span className="rounded-full border border-dashed px-2 text-xs">Reopened after grading — waiting for a new answer or a new grade</span> : null}
          {item.list === "to_review" && learner ? (
            <MarkReadButton learnerId={learner.id} items={[{ kind: "answer", itemId: attempt.id }]} state={item.isNew ? "read" : "unread"} />
          ) : null}
        </div>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-normal text-muted-foreground">
          <span className="font-semibold text-foreground">Ch {question.chapter} · Q{question.position}</span>
          <span>{TYPE_LABEL[question.type]}</span>
          <span>Tier: {question.tier}</span>
          <span>Skill: {question.skill}</span>
          <span>Syllabus {question.syllabusRef}</span>
          <span>Submitted {new Date(attempt.submittedAt).toLocaleString()} · attempt {attempt.attemptNumber}</span>
          {item.gradedAt && item.list === "graded" ? <span>Graded {new Date(item.gradedAt).toLocaleString()}</span> : null}
        </p>
        <p className="whitespace-pre-wrap font-normal">{question.prompt}</p>
        {question.image ? <PlacementImage image={question.image} url={urls.get(question.image.path)} /> : null}
        {question.type === "multiple_choice" ? (
          <ul className="space-y-1 text-sm font-normal">
            {(question.options ?? []).map((option) => (
              <li key={option.id} className={option.id === key?.correctOption ? "font-semibold" : undefined}>
                {option.id}) {option.text ?? "(picture)"} {option.id === key?.correctOption ? "✓ correct" : ""}
                {option.image ? <PlacementImage image={option.image} url={urls.get(option.image.path)} small /> : null}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-sm font-normal">
          <span className="font-medium">{learner?.name}&apos;s answer: </span>
          <span className="whitespace-pre-wrap">{describeAnswer(question, attempt.answer)}</span>
        </p>
        <p className="flex flex-wrap items-center gap-2 text-sm font-normal">
          {question.type === "multiple_choice" ? <span className="rounded border px-2 py-0.5">{HINT[keyMatch(attempt.answer, key)]}</span> : null}
          <span className="rounded border px-2 py-0.5">Result: {RESULT_LABEL[reviewerResult(question.type, attempt)]}</span>
          {override ? <span className="rounded border border-amber-600 px-2 py-0.5">Overridden by David (key said {override})</span> : null}
          {attempt.humanReviews.length ? (
            <span className="rounded border px-2 py-0.5">{visible ? `Visible to ${learner?.name}` : "Withdrawn — hidden"}</span>
          ) : (
            <span className="rounded border px-2 py-0.5">Hidden until reviewed</span>
          )}
          <Link href={`/study/review/${attempt.id}`} className="underline underline-offset-4">
            {attempt.humanReviews.length ? "Change grade" : "Review this answer"}
          </Link>
        </p>
        {attempt.humanReviews.length ? <ResultVisibilityButton attemptId={attempt.id} visible={visible} /> : null}
        {key ? (
          <details className="rounded-md border border-amber-500/50 p-2 text-sm font-normal">
            <summary className="cursor-pointer font-medium">Private key — never shown to Lauren</summary>
            <div className="mt-2 space-y-1">
              <p><span className="font-medium">Model answer:</span> {key.modelAnswer}</p>
              <p className="font-medium">Key points:</p>
              <ul className="list-disc pl-6">{key.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
              {key.misconceptions.length ? (
                <>
                  <p className="font-medium">Misconceptions:</p>
                  <ul className="list-disc pl-6">{key.misconceptions.map((entry) => <li key={entry}>{entry}</li>)}</ul>
                </>
              ) : null}
              <p><span className="font-medium">{DESCRIPTOR_LABELS.clear}:</span> {key.descriptors.clear}</p>
              <p><span className="font-medium">{DESCRIPTOR_LABELS.developing}:</span> {key.descriptors.developing}</p>
              <p><span className="font-medium">{DESCRIPTOR_LABELS.revisit}:</span> {key.descriptors.revisit}</p>
              <p><span className="font-medium">Teaching note:</span> {key.teachingNote}</p>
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
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/study/review" className="underline underline-offset-4">← Review queue</Link>
        <FreshOnShow label="Check for new submissions" />
      </div>
      {problem ? <p role="alert">{problem}</p> : null}
      {!problem && questions === null ? <p role="status">The placement test is not set up yet (migration 0008).</p> : null}
      {questions && learners.length === 0 ? <p>No learners are assigned to you, or a learner has not allowed reviewer access.</p> : null}
      {learner ? (
        <>
          <RememberView query={reviewerViewQuery({ ...view, learner: learner.id })} />
          {learners.length > 1 ? (
            <nav aria-label="Learner" className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">Learner:</span>
              {learners.map((entry) => (
                <Link
                  key={entry.id}
                  href={`/study/review/placement?${reviewerViewQuery({ ...view, learner: entry.id })}`}
                  aria-current={entry.id === learner.id ? "page" : undefined}
                  className={`rounded-full border px-3 py-1 ${entry.id === learner.id ? "border-foreground bg-foreground text-background" : ""}`}
                >
                  {entry.name}
                  {entry.test ? " (test account)" : ""}
                </Link>
              ))}
            </nav>
          ) : null}
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            {learner.name}
            {learner.test ? <span className="rounded-full border border-dashed px-2 py-0.5 text-sm font-normal">Test account — excluded from summaries and exports</span> : null}
          </h2>
          <nav aria-label="Lists" className="flex flex-wrap gap-2">
            {(Object.keys(LIST_LABEL) as ReviewerView["list"][]).map((list) => (
              <Link
                key={list}
                href={href({ list })}
                aria-current={view.list === list ? "page" : undefined}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium ${view.list === list ? "border-foreground bg-foreground text-background" : ""}`}
              >
                {LIST_LABEL[list]} {counts[list]}
                {list === "to_review" && newAnswers.length ? ` · ${newAnswers.length} new` : ""}
              </Link>
            ))}
          </nav>

          {view.list === "to_review" ? (
            <section className="space-y-2" aria-label="To review">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                Oldest submission first. Grading an answer moves it to Graded.
                {newAnswers.length ? <MarkReadButton learnerId={learner.id} items={newAnswers.map((item) => ({ kind: "answer" as const, itemId: item.attempt.id }))} label="Mark all as read" /> : null}
              </p>
              {lists.toReview.length ? <ol className="space-y-3">{lists.toReview.map(card)}</ol> : <p>Nothing to review.</p>}
            </section>
          ) : null}

          {view.list === "graded" ? (
            <section className="space-y-2" aria-label="Graded">
              <nav aria-label="Filter" className="flex flex-wrap gap-2 text-sm">
                {GRADED_FILTERS.map((entry) => (
                  <Link
                    key={entry.id}
                    href={href({ filter: entry.id })}
                    aria-current={view.filter === entry.id ? "page" : undefined}
                    className={`rounded-full border px-3 py-1 ${view.filter === entry.id ? "border-foreground bg-foreground text-background" : ""}`}
                  >
                    {entry.label} {gradedTally[entry.id]}
                  </Link>
                ))}
              </nav>
              <p className="flex flex-wrap gap-3 text-sm">
                Sort:
                <Link href={href({ sort: "question" })} aria-current={view.sort === "question" ? "page" : undefined} className={view.sort === "question" ? "font-semibold" : "underline underline-offset-4"}>Question order</Link>
                <Link href={href({ sort: "graded" })} aria-current={view.sort === "graded" ? "page" : undefined} className={view.sort === "graded" ? "font-semibold" : "underline underline-offset-4"}>Recently graded first</Link>
              </p>
              {gradedShown.length ? <ol className="space-y-3">{gradedShown.map(card)}</ol> : <p>No graded answers{view.filter === "all" ? "" : " in this filter"}.</p>}
            </section>
          ) : null}

          {view.list === "not_answered" ? (
            <section className="space-y-2" aria-label="Not answered">
              <p className="text-sm text-muted-foreground">Questions {learner.name} has not submitted yet ({lists.notAnswered.length} of {all.length}).</p>
              <ul className="space-y-1">
                {topics.map((topic) => {
                  const missing = lists.notAnswered.filter((question) => question.chapter === topic.number);
                  if (missing.length === 0) return null;
                  return (
                    <li key={topic.number}>
                      <span className="font-medium">Chapter {topic.number}</span>
                      {open.has(topic.number) ? "" : ` (hidden from ${learner.name})`}: {missing.map((question) => `Q${question.position}`).join(", ")}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {view.list === "replies" ? (
            <section className="space-y-3" aria-label="Replies">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                Placement questions with messages from {learner.name} that you have not marked read.
                {unreadReplyIds.length ? <MarkReadButton learnerId={learner.id} items={unreadReplyIds} label="Mark all as read" /> : null}
              </p>
              {replyQuestions.length === 0 ? <p>No new messages.</p> : null}
              {replyQuestions.map((question) => {
                const thread = threadFor(question);
                const attempt = tracking?.latest.get(question.id);
                return (
                  <article key={question.id} className={`space-y-2 rounded-lg border p-3 ${NEW_OUTLINE}`}>
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <NewLabel>New reply</NewLabel>
                      Ch {question.chapter} · Q{question.position}
                      {attempt ? <Link href={`/study/review/${attempt.id}`} className="font-normal underline underline-offset-4">Open the question</Link> : <span className="text-sm font-normal text-muted-foreground">(not answered yet)</span>}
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

          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Chapters</h2>
            <ol className="space-y-2">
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
                    <details className="rounded-xl border p-4">
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-2 font-semibold">
                          {topic.number}. {topic.title}
                          <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${open.has(topic.number) ? "border-green-700 bg-green-100 text-green-950" : "border-dashed text-muted-foreground"}`}>
                            {open.has(topic.number) ? `Visible to ${learner.name}` : `Hidden from ${learner.name}`}
                          </span>
                        </span>
                        <span className="text-sm">
                          {submittedCount} of {rows.length} submitted{state.submitted ? " · chapter submitted" : state.reopenedAt ? " · reopened" : ""}
                          {` · ${toReview} to review · ${visibleCount} of ${rows.length} results visible to ${learner.name}`}
                        </span>
                      </summary>
                      <div className="mt-3 space-y-3">
                        {learner.test ? null : (
                          <div className="space-y-1 text-sm">
                            <p className="font-medium">{counts(summary.all)}</p>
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
