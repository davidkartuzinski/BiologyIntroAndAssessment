import { ReviewResultPanel } from "@/components/attempts/review-status";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { PEN } from "@/components/ruled";
import { readableResponse, type EntryBlock } from "@/content/teaching-patterns/responses.ts";
import type { SentAnswer } from "@/lib/lessons/sent";
import { cn } from "@/lib/utils";

/** An answer from a lesson activity, box by box, in words. */
export function EntryAnswers({ block, answers }: { block: EntryBlock; answers: Record<string, string> }) {
  return (
    <dl className="space-y-3">
      {readableResponse(block, answers).map(({ key, label, value }) => (
        <div key={key} className="space-y-1">
          <dt className="text-sm font-semibold text-foreground">{label}</dt>
          <dd className={cn("whitespace-pre-wrap", PEN)}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The teacher's feedback under a graded activity, with the answer it is about. */
export function SentFeedback({ block, feedback }: { block: EntryBlock; feedback: NonNullable<SentAnswer["feedback"]> }) {
  const { attempt, onNewest, reviewerName, isNew } = feedback;
  const review = attempt.humanReviews[0];
  return (
    <div className={cn("mt-4 space-y-2 rounded-xl", isNew && `${NEW_OUTLINE} p-2`)}>
      {isNew ? <NewLabel>New feedback</NewLabel> : null}
      {onNewest ? null : <p className="text-sm font-semibold">This feedback is about an earlier answer you sent.</p>}
      <ReviewResultPanel title="Feedback" outcome={review.outcome} reviewerName={reviewerName} reviewedAt={review.reviewedAt} comments={review.comments} learnerMessage />
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">The answer you sent</summary>
        <div className="pb-3"><EntryAnswers block={block} answers={attempt.answer.parts} /></div>
      </details>
    </div>
  );
}
