import { CheckCircle2, CircleDot, Clock, FileEdit, History, MessageSquareText, MinusCircle, RotateCcw } from "lucide-react";
import { LEARNER_OUTCOME_MESSAGE } from "@/lib/attempts/logic";
import { reviewStateClass, reviewStateLabel, type ReviewState } from "@/lib/attempts/review-status";
import { cn } from "@/lib/utils";

const STATE_ICON: Record<ReviewState, typeof CheckCircle2> = {
  clear: CheckCircle2,
  developing: CircleDot,
  revisit: RotateCcw,
  not_assessed: MinusCircle,
  reflection_noted: MessageSquareText,
  awaiting_review: Clock,
  draft: FileEdit,
  not_started: MinusCircle,
  superseded: History,
};

/** Shared status badge: same colours and labels on every page, paired with an icon so colour is never the only cue. */
export function ReviewStatusBadge({ state, prefix, className }: { state: ReviewState; prefix?: string; className?: string }) {
  const Icon = STATE_ICON[state];
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold",
        reviewStateClass[state],
        className,
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span>
        {prefix}
        {reviewStateLabel[state]}
      </span>
    </span>
  );
}

/** Highlights the review result only, never the learner's own answer. */
export function ReviewResultPanel({
  outcome,
  reviewerName,
  reviewedAt,
  comments,
  title = "Review",
  renderComments,
  learnerMessage = false,
}: {
  outcome: ReviewState;
  reviewerName: string;
  reviewedAt: string;
  comments: string | null;
  title?: string;
  /** Learner pages pass the glossary linker here; text is unchanged. */
  renderComments?: (text: string) => React.ReactNode;
  /** Learner pages: also show the agreed message for this outcome. */
  learnerMessage?: boolean;
}) {
  const message = learnerMessage && outcome in LEARNER_OUTCOME_MESSAGE ? LEARNER_OUTCOME_MESSAGE[outcome as keyof typeof LEARNER_OUTCOME_MESSAGE] : null;
  const Icon = STATE_ICON[outcome];
  return (
    <section className={cn("space-y-2 rounded-xl border-2 p-5 shadow-2xs", reviewStateClass[outcome])} aria-label={title}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon className="size-5 shrink-0" aria-hidden />
        <span>Outcome: {reviewStateLabel[outcome]}</span>
      </p>
      {message ? <p className="font-medium">{message}</p> : null}
      <p className="text-sm opacity-90">
        Reviewed by {reviewerName} · <time dateTime={reviewedAt}>{new Date(reviewedAt).toLocaleString()}</time>
      </p>
      {comments ? <p className="whitespace-pre-wrap pt-1">{renderComments ? renderComments(comments) : comments}</p> : null}
    </section>
  );
}
