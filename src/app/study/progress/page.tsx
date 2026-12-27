import Link from "next/link";
import { MarkFeedbackSeen } from "@/components/attempts/mark-seen";
import { ProgressTable } from "@/components/attempts/progress-table";
import { ReviewResultPanel, ReviewStatusBadge } from "@/components/attempts/review-status";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { getViewer } from "@/lib/auth/viewer";
import { learnerProgress } from "@/lib/attempts/learner-progress";
import { assessmentHref, getCourse } from "@/lib/content";
import { activityName } from "@/lib/lessons/answers.ts";
import { listPublished } from "@/lib/lessons/published";
import { sentFrom, type SentFrom } from "@/lib/lessons/sent";
import { glossaryForPage } from "@/lib/glossary/linker";

export default async function ProgressPage() {
  const viewer = await getViewer();
  const unit = getCourse().units[0];
  const progress = await learnerProgress(viewer, unit);
  const { linker } = await glossaryForPage(viewer);
  const lessonAnswers = progress.ok ? progress.lessonAnswers : [];
  const [sources, published] = lessonAnswers.length > 0 ? await Promise.all([sentFrom(lessonAnswers).catch(() => new Map<string, SentFrom>()), listPublished(viewer).catch(() => [])]) : [new Map<string, SentFrom>(), []];
  return (
    <PageShell
      title="Progress"
      intro="Based on answers you have submitted and reviews David has recorded. Opening a lesson does not count as understanding."
    >
      <Alert tone="info">
        This does not estimate readiness for the full IGCSE examination.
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
          {progress.rows.some((row) => progress.latestReviews.has(row.questionId)) ? (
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
            </section>
          ) : null}
          {progress.lessonAnswers.length > 0 ? (
            <section className="space-y-4">
              <h2 className="font-heading text-2xl font-semibold">Answers from lessons</h2>
              <ul className="divide-y divide-border border-y border-border">
                {progress.lessonAnswers.map((attempt) => {
                  const source = sources.get(attempt.id);
                  const review = progress.latestReviews.get(attempt.questionId);
                  const isNew = review ? (progress.unread ?? []).includes(review.id) : false;
                  const open = source && published.some((lesson) => lesson.subject === source.subject && lesson.id === source.lessonId);
                  const name = source ? `${source.lessonTitle}: ${activityName(source.block)}` : "Answer from a lesson";
                  return (
                    <li key={attempt.id} className="space-y-3 py-4">
                      <h3 className="flex flex-wrap items-center gap-2.5 font-heading text-lg font-semibold">
                        {isNew ? <NewLabel>New feedback</NewLabel> : null}
                        {open ? <Link href={`/study/lessons/${source.subject}/${source.lessonId}#${source.block.id}`} className="inline-flex min-h-11 items-center text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary">{name}</Link> : <span>{name}</span>}
                      </h3>
                      {review ? (
                        <ReviewResultPanel outcome={review.outcome} reviewerName={review.reviewerName} reviewedAt={review.reviewedAt} comments={review.comments} renderComments={(text) => linker.render(text)} learnerMessage />
                      ) : (
                        <ReviewStatusBadge state="awaiting_review" />
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          <MarkFeedbackSeen reviewIds={progress.unread ?? []} />
        </>
      ) : (
        <p className="text-muted-foreground">{progress.message}</p>
      )}
    </PageShell>
  );
}
