import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonAnswerKey } from "@/components/attempts/answer-key";
import { StatusBadge } from "@/components/attempts/attempt-history";
import { ReviewForm } from "@/components/attempts/review-forms";
import { ReviewResultPanel, ReviewStatusBadge } from "@/components/attempts/review-status";
import { FreshOnShow } from "@/components/fresh-on-show";
import { LessonQuestion, RealWorldExercise } from "@/components/lessons/lesson-blocks";
import { EntryAnswers } from "@/components/lessons/sent-answer";
import { NewLabel } from "@/components/new-label";
import { PageShell } from "@/components/page-shell";
import { TeachingPattern } from "@/components/teaching-patterns";
import { Alert } from "@/components/ui/alert";
import type { EntryBlock } from "@/content/teaching-patterns/responses.ts";
import { placeInQueue, supersededBy } from "@/lib/attempts/progress";
import { attemptsForQuestion, learnerDisplayName, reviewQueue, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import type { Viewer } from "@/lib/auth/viewer";
import { activityName } from "@/lib/lessons/answers.ts";
import { markingFor, sentFrom } from "@/lib/lessons/sent";
import { isPlacementQuestionId } from "@/lib/placement/logic";

function Activity({ block }: { block: EntryBlock }) {
  if (block.type === "teaching-pattern") return <TeachingPattern block={block} />;
  return block.type === "question" ? <LessonQuestion {...block} /> : <RealWorldExercise {...block} />;
}

/** Grading page for one answer from a lesson. The page has already checked that this reviewer may see the attempt. */
export async function LessonAttemptReview({ viewer, attempt }: { viewer: Viewer; attempt: AttemptSummary }) {
  const [history, queue, learnerName] = await Promise.all([attemptsForQuestion(attempt.learnerId, attempt.questionId), reviewQueue(viewer.userId), learnerDisplayName(attempt.learnerId)]);
  const sources = await sentFrom(history);
  const source = sources.get(attempt.id);
  if (!source) notFound();
  const { block } = source;
  const [marking, names] = await Promise.all([markingFor(viewer, attempt, block), reviewerNames(history.flatMap((other) => other.humanReviews.map((review) => review.reviewerId)))]);
  const newer = supersededBy(attempt, history);
  const latest = newer ? history.find((other) => other.attemptNumber === newer) : undefined;
  const previous = history.filter((other) => other.attemptNumber < attempt.attemptNumber).reverse();
  const { place, total, nextId } = placeInQueue(queue.filter((other) => !isPlacementQuestionId(other.questionId)), attempt.id);

  return (
    <PageShell layout="wide" eyebrow={`${source.lessonTitle}, attempt ${attempt.attemptNumber}${newer ? `, replaced by attempt ${newer}` : ""}`} title={activityName(block)}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <Link href="/study/review" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Back to the review queue</Link>
        <FreshOnShow label="Check for newer submissions" />
        {place >= 0 ? <span className="text-muted-foreground sm:ml-auto">Answer {place + 1} of {total} to review</span> : null}
      </div>
      {latest ? (
        <Alert tone="warning" role="alert">
          This is not {learnerName}’s latest answer. Attempt {latest.attemptNumber} was submitted {new Date(latest.submittedAt).toLocaleString()}.{" "}
          <Link href={`/study/review/${latest.id}`} className="font-semibold underline underline-offset-4">Review the latest attempt</Link>
        </Alert>
      ) : null}
      <div className="grid gap-10 @min-[52rem]/wide:grid-cols-[minmax(0,1fr)_19rem] @min-[52rem]/wide:gap-12">
        <div className="space-y-6">
          <section aria-labelledby="answer-heading" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="answer-heading" className="font-sans text-sm font-bold">{learnerName}’s answer</h2>
              {!newer && attempt.humanReviews.length === 0 ? <NewLabel>{attempt.attemptNumber > 1 ? "Revised answer — not reviewed yet" : "New answer — not reviewed yet"}</NewLabel> : <StatusBadge attempt={attempt} />}
            </div>
            <EntryAnswers block={block} answers={attempt.answer.parts} />
            <p className="text-xs text-muted-foreground">Submitted {new Date(attempt.submittedAt).toLocaleString()}, from version {source.version} of the lesson. Empty boxes are left out.</p>
          </section>
          <details className="border-y border-border">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-foreground">See the activity as {learnerName} saw it</summary>
            <div className="py-5"><Activity block={block} /></div>
          </details>
        </div>
        <LessonAnswerKey marking={marking} />
      </div>
      {previous.length > 0 ? (
        <details className="border-y border-border">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-foreground">Previous attempts ({previous.length})</summary>
          <ol className="space-y-4 pb-5">
            {previous.map((older) => (
              <li key={older.id} className="space-y-2 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">Attempt {older.attemptNumber}, {new Date(older.submittedAt).toLocaleString()}</p>
                {older.humanReviews[0] ? <ReviewStatusBadge state={older.humanReviews[0].outcome} prefix="Reviewed then: " /> : null}
                <EntryAnswers block={sources.get(older.id)?.block ?? block} answers={older.answer.parts} />
                {older.humanReviews[0]?.comments ? <p className="text-sm text-muted-foreground">Feedback then: {older.humanReviews[0].comments}</p> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <section aria-label="Human reviews" className="space-y-5">
        {attempt.humanReviews.map((review) => (
          <ReviewResultPanel key={review.id} outcome={review.outcome} reviewerName={review.reviewerId === viewer.userId ? "you" : (names.get(review.reviewerId) ?? "a reviewer")} reviewedAt={review.reviewedAt} comments={review.comments} />
        ))}
        {latest ? <p className="text-sm text-muted-foreground">Reviews are recorded on the latest attempt only.</p> : <ReviewForm attemptId={attempt.id} isReflection={false} learnerName={learnerName} nextHref={nextId ? `/study/review/${nextId}` : null} />}
      </section>
    </PageShell>
  );
}
