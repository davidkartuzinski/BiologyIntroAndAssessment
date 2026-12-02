import { MarkFeedbackSeen } from "@/components/attempts/mark-seen";
import { ProgressTable } from "@/components/attempts/progress-table";
import { ReviewResultPanel } from "@/components/attempts/review-status";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { getViewer } from "@/lib/auth/viewer";
import { learnerProgress } from "@/lib/attempts/learner-progress";
import { assessmentHref, getCourse } from "@/lib/content";
import { glossaryForPage } from "@/lib/glossary/linker";

export default async function ProgressPage() {
  const viewer = await getViewer();
  const unit = getCourse().units[0];
  const progress = await learnerProgress(viewer, unit);
  const { linker } = await glossaryForPage();
  return (
    <PageShell
      title="Progress"
      intro="Based on answers you have submitted and reviews David has recorded. Opening a lesson does not count as understanding."
    >
      <Alert tone="info">
        This shows the introductory pilot only. It does not estimate readiness for the full IGCSE examination.
      </Alert>
      {progress.ok ? (
        <>
          <FreshOnShow />
          <div className="space-y-1.5 rounded-2xl border border-border bg-card p-5 shadow-2xs">
            <p className="font-semibold text-foreground">
              {progress.summary.submitted} of {progress.summary.total} questions submitted · {progress.summary.reviewed} reviewed ·{" "}
              {progress.summary.awaitingReview} awaiting review
              {progress.summary.anotherAttemptSuggested ? ` · ${progress.summary.anotherAttemptSuggested} with another attempt suggested` : ""}
            </p>
            <p className="text-sm text-muted-foreground">
              “Reviewed” records David’s outcome; it does not by itself mean mastered. Total attempts submitted: {progress.summary.totalAttempts}.
            </p>
          </div>
          <ProgressTable
            rows={progress.rows}
            assessmentHref={assessmentHref(unit.id)}
            unread={progress.unread ?? []}
            reviewIdByQuestion={new Map([...progress.latestReviews].map(([questionId, review]) => [questionId, review.id]))}
          />
          {progress.latestReviews.size > 0 ? (
            <section className="space-y-4">
              <h2 className="font-heading text-2xl font-semibold">Latest feedback</h2>
              {progress.rows
                .filter((row) => progress.latestReviews.has(row.questionId))
                .map((row) => {
                  const review = progress.latestReviews.get(row.questionId)!;
                  const isNew = (progress.unread ?? []).includes(review.id);
                  return (
                    <div key={row.questionId} className={`space-y-2 rounded-2xl ${isNew ? `${NEW_OUTLINE} p-3` : ""}`}>
                      <h3 className="flex flex-wrap items-center gap-2.5 font-heading text-lg font-semibold">
                        {isNew ? <NewLabel>New feedback</NewLabel> : null}
                        <span>Question {row.number}: {row.title} (attempt {review.attemptNumber})</span>
                      </h3>
                      <ReviewResultPanel outcome={review.outcome} reviewerName={review.reviewerName} reviewedAt={review.reviewedAt} comments={review.comments} renderComments={(text) => linker.render(text)} learnerMessage />
                    </div>
                  );
                })}
              <MarkFeedbackSeen reviewIds={progress.unread ?? []} />
            </section>
          ) : null}
        </>
      ) : (
        <p className="text-muted-foreground">{progress.message}</p>
      )}
    </PageShell>
  );
}
