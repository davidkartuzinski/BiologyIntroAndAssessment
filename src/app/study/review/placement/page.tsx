import Link from "next/link";
import { DESCRIPTOR_LABELS } from "@/lib/attempts/logic";
import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { PlacementImage } from "@/components/placement/placement-image";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { ChapterVisibilityButton, ConfirmMatchesButton, ReopenButton, ResultVisibilityButton } from "@/components/placement/review-buttons";
import { StoreError, learnerDisplayName, reviewQueue, reviewableLearners, type AttemptSummary } from "@/lib/attempts/store";
import { testAccountIds } from "@/lib/auth/test-accounts";
import { requireRole } from "@/lib/auth/viewer";
import { getCourse } from "@/lib/content";
import { answerKeys } from "@/lib/placement/answer-keys";
import {
  RESULT_LABEL,
  answerLocked,
  confirmableMatches,
  describeAnswer,
  isPlacementQuestionId,
  keyMatch,
  latestAttemptByQuestion,
  latestOutcome,
  resultVisible,
  reviewerResult,
  summarise,
  type VisibilityEvent,
  type AnswerKey,
  type ReviewerQuestion,
} from "@/lib/placement/logic";
import { chapterStates, imageLinks, imagePathsOf, learnerVisibleChapters, resultEvents, reviewerQuestions, type ChapterState } from "@/lib/placement/store";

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

/** David's Placement Results: summaries, keys, confirmation, release and reopen. Reviewer only. */
export default async function PlacementResultsPage() {
  const viewer = await requireRole("reviewer");
  const topics = getCourse().syllabusTopics;
  let problem: string | null = null;
  let questions: ReviewerQuestion[] | null = null;
  let keys = new Map<string, AnswerKey>();
  let learners: { id: string; name: string; test: boolean; attempts: AttemptSummary[]; states: Map<number, ChapterState>; events: Map<string, VisibilityEvent[]>; open: Set<number> }[] = [];
  try {
    questions = await reviewerQuestions(viewer);
    if (questions) {
      keys = await answerKeys(viewer, questions.map((question) => ({ id: question.id, version: question.version })));
      const [ids, all] = await Promise.all([reviewableLearners(viewer.userId), reviewQueue(viewer.userId)]);
      const tests = await testAccountIds(ids);
      learners = await Promise.all(
        ids.map(async (id) => ({
          id,
          name: await learnerDisplayName(id),
          test: tests.has(id),
          attempts: all.filter((attempt) => attempt.learnerId === id && isPlacementQuestionId(attempt.questionId)),
          states: await chapterStates(viewer, id),
          events: await resultEvents(viewer, id),
          open: await learnerVisibleChapters(viewer, id),
        })),
      );
      learners.sort((a, b) => Number(a.test) - Number(b.test)); // real learners first
    }
  } catch (error) {
    problem = error instanceof StoreError ? error.message : "Placement results could not be loaded.";
  }
  const all = questions ?? [];
  const urls = await imageLinks(imagePathsOf(all)).catch(() => new Map<string, string>());

  return (
    <PageShell
      title="Placement Results"
      intro="Per chapter: Lauren's answers with the key and confirmation of multiple choice. Once she has submitted a chapter, each result is visible to her as soon as you review it — only right / wrong / didn't know or your outcome label, never the key or your notes. You can withdraw any result."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/study/review" className="underline underline-offset-4">← Review queue</Link>
        <FreshOnShow label="Check for new submissions" />
      </div>
      {problem ? <p role="alert">{problem}</p> : null}
      {!problem && questions === null ? <p role="status">The placement test is not set up yet (migration 0008).</p> : null}
      {questions && learners.length === 0 ? <p>No learners are assigned to you, or a learner has not allowed reviewer access.</p> : null}
      {learners.map((learner) => (
        <section key={learner.id} className="space-y-3">
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
            {learner.name}
            {learner.test ? <span className="rounded-full border border-dashed px-2 py-0.5 text-sm font-normal">Test account — excluded from summaries and exports</span> : null}
          </h2>
          <ol className="space-y-3">
            {topics.map((topic) => {
              const inChapter = all.filter((question) => question.chapter === topic.number);
              if (inChapter.length === 0) return null;
              const latest = latestAttemptByQuestion(learner.attempts.filter((attempt) => inChapter.some((question) => question.id === attempt.questionId)));
              const state = learner.states.get(topic.number) ?? { submitted: false, released: false, reopenedAt: null };
              const rows = inChapter.map((question) => ({ question, attempt: latest.get(question.id), result: reviewerResult(question.type, latest.get(question.id)), tier: question.tier, skill: question.skill }));
              const summary = summarise(rows);
              const confirmable = confirmableMatches(inChapter, latest, keys).length;
              const visibleTo = (attempt: AttemptSummary | undefined) => Boolean(attempt && resultVisible(state.submitted, attempt.humanReviews, learner.events.get(attempt.id) ?? []));
              const visibleCount = rows.filter((row) => visibleTo(row.attempt)).length;
              // Answers arrive one at a time; a partly answered chapter is normal.
              const submittedCount = rows.filter((row) => answerLocked(state.submitted, row.attempt?.submittedAt, state.reopenedAt)).length;
              // New answers = submitted and not yet reviewed (the same rule as the review queue).
              const toReview = rows.filter((row) => row.attempt && !latestOutcome(row.attempt)).length;
              const counts = (entry: ReturnType<typeof summarise>["all"]) =>
                `${entry.correct} correct · ${entry.incorrect} incorrect · ${entry.dontKnow} I don't know · ${entry.written} written reviewed · ${entry.notReviewed} to review · ${entry.notAnswered} not answered`;
              return (
                <li key={topic.number}>
                  <details className="rounded-xl border p-4">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-2 font-semibold">
                        {topic.number}. {topic.title}
                        <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${learner.open.has(topic.number) ? "border-green-700 bg-green-100 text-green-950" : "border-dashed text-muted-foreground"}`}>
                          {learner.open.has(topic.number) ? `Visible to ${learner.name}` : `Hidden from ${learner.name}`}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        {toReview ? <NewLabel>{toReview} new answer{toReview === 1 ? "" : "s"} to review</NewLabel> : null}
                        {submittedCount} of {rows.length} submitted{state.submitted ? " · chapter submitted" : state.reopenedAt ? " · reopened" : ""}
                        {" · "}
                        {visibleCount} of {rows.length} results visible to {learner.name}
                      </span>
                    </summary>
                    <div className="mt-3 space-y-4">
                      {learner.test ? null : (
                        <div className="space-y-1 text-sm">
                          <p className="font-medium">{counts(summary.all)}</p>
                          {summary.byTier.map((entry) => <p key={entry.tier}>{entry.tier === "core" ? "Core" : "Supplement"}: {counts(entry)}</p>)}
                          <p className="text-muted-foreground">By skill: {summary.bySkill.map((entry) => `${entry.skill} ${entry.correct}/${entry.total} correct, ${entry.dontKnow} didn't know`).join(" · ")}</p>
                        </div>
                      )}
                      <div className="flex flex-wrap items-start gap-3">
                        <ChapterVisibilityButton learnerId={learner.id} learnerName={learner.name} chapter={topic.number} visible={learner.open.has(topic.number)} />
                        {confirmable ? <ConfirmMatchesButton learnerId={learner.id} chapter={topic.number} count={confirmable} /> : null}
                        {submittedCount > 0 ? <ReopenButton learnerId={learner.id} chapter={topic.number} /> : null}
                      </div>
                      <ol className="space-y-3">
                        {rows.map(({ question, attempt, result }) => {
                          const key = keys.get(question.id);
                          return (
                            <li key={question.id} className={`space-y-2 rounded-lg border p-3 ${attempt && !latestOutcome(attempt) ? NEW_OUTLINE : ""}`}>
                              {attempt && !latestOutcome(attempt) ? <NewLabel>{attempt.attemptNumber > 1 ? `Revised answer · attempt ${attempt.attemptNumber} — to review` : "New answer — to review"}</NewLabel> : null}
                              <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                <span className="font-semibold text-foreground">Q{question.position}</span>
                                <span>{TYPE_LABEL[question.type]}</span>
                                <span>Tier: {question.tier}</span>
                                <span>Skill: {question.skill}</span>
                                <span>Syllabus {question.syllabusRef}</span>
                                {question.firstPrinciples ? <span>First principles</span> : null}
                                <span>v{question.version}</span>
                              </p>
                              <p className="whitespace-pre-wrap">{question.prompt}</p>
                              {question.image ? <PlacementImage image={question.image} url={urls.get(question.image.path)} /> : null}
                              {question.type === "multiple_choice" ? (
                                <ul className="space-y-1 text-sm">
                                  {(question.options ?? []).map((option) => (
                                    <li key={option.id} className={option.id === key?.correctOption ? "font-semibold" : undefined}>
                                      {option.id}) {option.text ?? "(picture)"} {option.id === key?.correctOption ? "✓ correct" : ""}
                                      {option.image ? <PlacementImage image={option.image} url={urls.get(option.image.path)} small /> : null}
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                              <p className="text-sm">
                                <span className="font-medium">{learner.name}&apos;s answer: </span>
                                <span className="whitespace-pre-wrap">{describeAnswer(question, attempt?.answer)}</span>
                              </p>
                              <p className="flex flex-wrap items-center gap-2 text-sm">
                                {question.type === "multiple_choice" && attempt ? <span className="rounded border px-2 py-0.5">{HINT[keyMatch(attempt.answer, key)]}</span> : null}
                                <span className="rounded border px-2 py-0.5">Result: {RESULT_LABEL[result]}</span>
                                {attempt && state.submitted ? (
                                  <span className="rounded border px-2 py-0.5">
                                    {visibleTo(attempt) ? `Visible to ${learner.name}` : attempt.humanReviews.length ? "Withdrawn — hidden" : "Hidden until reviewed"}
                                  </span>
                                ) : null}
                                {attempt ? (
                                  <Link href={`/study/review/${attempt.id}`} className="underline underline-offset-4">Review this answer</Link>
                                ) : null}
                              </p>
                              {attempt && state.submitted && attempt.humanReviews.length ? <ResultVisibilityButton attemptId={attempt.id} visible={visibleTo(attempt)} /> : null}
                              {key ? (
                                <details className="rounded-md border border-amber-500/50 p-2 text-sm">
                                  <summary className="cursor-pointer font-medium">Private key — never shown to Lauren</summary>
                                  <div className="mt-2 space-y-1">
                                    <p><span className="font-medium">Model answer:</span> {key.modelAnswer}</p>
                                    <p className="font-medium">Key points:</p>
                                    <ul className="list-disc pl-6">{key.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
                                    {key.misconceptions.length ? (
                                      <>
                                        <p className="font-medium">Misconceptions:</p>
                                        <ul className="list-disc pl-6">{key.misconceptions.map((item) => <li key={item}>{item}</li>)}</ul>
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
                        })}
                      </ol>
                    </div>
                  </details>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </PageShell>
  );
}
