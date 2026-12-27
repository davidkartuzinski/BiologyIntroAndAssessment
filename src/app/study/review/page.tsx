import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ReviewStatusBadge } from "@/components/attempts/review-status";
import { FreshOnShow } from "@/components/fresh-on-show";
import { NewMessagesDot, NewMessagesText } from "@/components/replies/new-messages-dot";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { requireRole } from "@/lib/auth/viewer";
import { reviewQueueItems, type QueueItem } from "@/lib/attempts/progress";
import { StoreError, learnerDisplayName, reviewQueue, type AttemptSummary } from "@/lib/attempts/store";
import { findQuestion } from "@/lib/content/questions";
import { activityName, isLessonQuestionId } from "@/lib/lessons/answers.ts";
import { sentFrom, type SentFrom } from "@/lib/lessons/sent";
import { unreadReplySummary } from "@/lib/replies/store";
import { testAccountIds } from "@/lib/auth/test-accounts";
import { reviewerQuestions } from "@/lib/placement/store";
import { isPlacementQuestionId } from "@/lib/placement/logic";
import { placementReviewerSummary } from "@/lib/placement/reviewer-tracking";

export default async function ReviewQueuePage() {
  const viewer = await requireRole("reviewer");
  let items: QueueItem<AttemptSummary>[] = [];
  let problem: string | null = null;
  try {
    // Introductory answers only: Placement answers have their own To review / Graded lists on Placement Results.
    items = reviewQueueItems((await reviewQueue(viewer.userId)).filter((attempt) => !isPlacementQuestionId(attempt.questionId)));
  } catch (error) {
    problem = error instanceof StoreError ? error.message : "The queue could not be loaded.";
  }
  const [replies, placementSummary] = await Promise.all([unreadReplySummary(viewer), placementReviewerSummary(viewer)]);
  // Display only: titles for Placement Test items and a label for test accounts. Queue items and counts are unchanged.
  const placement = items.some((item) => item.latest.questionId.startsWith("pt-")) ? await reviewerQuestions(viewer).catch(() => null) : null;
  const placementTitle = new Map((placement ?? []).map((question) => [question.id, `Placement · Ch ${question.chapter} · Q${question.position}`]));
  // An answer from a lesson is named after its lesson and activity.
  const sources = await sentFrom(items.map((item) => item.latest)).catch(() => new Map<string, SentFrom>());
  const titleOf = (attempt: AttemptSummary) => {
    const question = findQuestion(attempt.questionId)?.question;
    if (question) return `Q${question.number}. ${question.title}`;
    const source = sources.get(attempt.id);
    return source ? `${source.lessonTitle}: ${activityName(source.block)}` : isLessonQuestionId(attempt.questionId) ? "Answer from a lesson" : (placementTitle.get(attempt.questionId) ?? attempt.questionId);
  };
  const tests = await testAccountIds([...new Set(items.map((item) => item.latest.learnerId))]);
  // Names appear once there is more than one student to tell apart.
  const learnerIds = [...new Set(items.map((item) => item.latest.learnerId))];
  const learnerNames = learnerIds.length > 1 ? new Map(await Promise.all(learnerIds.map(async (id) => [id, await learnerDisplayName(id)] as const))) : null;
  const awaiting = items.filter((item) => item.pending);
  const reviewed = items.filter((item) => !item.pending);

  const list = (rows: QueueItem<AttemptSummary>[]) => (
    <ul className="divide-y divide-border border-t-2 border-b border-t-foreground border-b-border">
      {rows.map(({ latest, attemptCount, outcome, pending }) => {
        return (
          <li key={latest.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
            <span className="flex flex-wrap items-center gap-2.5">
              {/* Display only: the same "pending" the queue already uses, so the label clears when reviewed. */}
              {pending ? <NewLabel>{latest.attemptNumber > 1 ? `Revised answer · attempt ${latest.attemptNumber}` : "New answer"}</NewLabel> : null}
              <Link href={`/study/review/${latest.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
                {titleOf(latest)}
              </Link>
              {learnerNames ? <span className="font-medium">{learnerNames.get(latest.learnerId)}</span> : null}
              {tests.has(latest.learnerId) ? <Badge variant="warning">Test account</Badge> : null}
            </span>
            <span className="flex flex-wrap items-center gap-2.5 text-sm text-muted-foreground">
              <span>Attempt {latest.attemptNumber} (latest of {attemptCount}) · {new Date(latest.submittedAt).toLocaleString()}</span>
              {outcome ? <ReviewStatusBadge state={outcome} prefix="Reviewed: " /> : <ReviewStatusBadge state="awaiting_review" />}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <PageShell
      title="Review queue"
      intro="One item per question, pointing to the student’s latest submission. Earlier attempts are history only and do not need separate review."
    >
      <div className="flex flex-wrap items-center gap-3">
        <FreshOnShow label="Check for new submissions" />
        {viewer.administrator ? <Link href="/study/review/export" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Export assessment for course planning</Link> : null}
        {/* Messages are counted apart from the queue; they never add or remove queue items. */}
        <Button asChild variant="outline" className="relative gap-2">
          <Link href="/study/review/replies">
            <NewMessagesDot count={replies?.total} />
            Messages
            {replies?.total ? <span aria-hidden className="inline-flex min-w-6 items-center justify-center rounded-sm bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{replies.total}</span> : null}
            <NewMessagesText count={replies?.total} />
          </Link>
        </Button>
      </div>
      {problem ? <Alert tone="error" role="alert">{problem}</Alert> : null}
      {placementSummary ? (
        <section className={`flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-5 py-4 shadow-2xs ${placementSummary.newAnswers ? NEW_OUTLINE : ""}`}>
          <span className="font-heading text-lg font-semibold text-foreground">Placement Test:</span>
          {placementSummary.newAnswers ? <NewLabel>{placementSummary.newAnswers} new answer{placementSummary.newAnswers === 1 ? "" : "s"}</NewLabel> : null}
          <span className="text-sm text-muted-foreground">To review {placementSummary.toReview} · Graded {placementSummary.graded}</span>
          <Link href="/study/review/placement" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Open Placement Results</Link>
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="font-heading text-2xl font-medium">Awaiting review ({awaiting.length})</h2>
        {awaiting.length ? list(awaiting) : <p className="text-muted-foreground">No submissions awaiting review.</p>}
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-2xl font-medium">Reviewed ({reviewed.length})</h2>
        {reviewed.length ? list(reviewed) : <p className="text-muted-foreground">No reviews yet.</p>}
      </section>
    </PageShell>
  );
}
