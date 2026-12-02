import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerText, StatusBadge } from "@/components/attempts/attempt-history";
import { ChangedAnswerText } from "@/components/attempts/changed-answer-text";
import { ReviewResultPanel, ReviewStatusBadge } from "@/components/attempts/review-status";
import { FreshOnShow } from "@/components/fresh-on-show";
import { describeSupport } from "@/lib/attempts/review-status";
import { PhotoLinkButton } from "@/components/attempts/photo-link-button";
import { FlagForm, ReviewForm } from "@/components/attempts/review-forms";
import { ContentBlocks } from "@/components/content/blocks";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { requireRole } from "@/lib/auth/viewer";
import { attachmentsForAttempt, attemptForReviewer, attemptsForQuestion, learnerDisplayName, reviewerNames } from "@/lib/attempts/store";
import { ReplyThread } from "@/components/replies/reply-thread";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreadsQuietly } from "@/lib/replies/store";
import { statusLabel } from "@/lib/attempts/logic";
import { supersededBy } from "@/lib/attempts/progress";
import { sectionHref } from "@/lib/content";
import { findQuestion } from "@/lib/content/questions";
import { getMarkingGuidance } from "@/lib/content/tutor-guide";
import { PlacementAttemptReview } from "@/components/placement/placement-attempt-review";
import { NewLabel } from "@/components/new-label";
import { isPlacementQuestionId } from "@/lib/placement/logic";

export default async function ReviewDetailPage({ params }: PageProps<"/study/review/[attemptId]">) {
  const viewer = await requireRole("reviewer");
  const { attemptId } = await params;
  const attempt = await attemptForReviewer(viewer.userId, attemptId);
  if (!attempt) notFound(); // also covers "not assigned to you", so existence is not revealed
  if (isPlacementQuestionId(attempt.questionId)) return <PlacementAttemptReview viewer={viewer} attempt={attempt} />;
  const found = findQuestion(attempt.questionId);
  if (!found) notFound();
  const { unit, question } = found;
  const [photos, history] = await Promise.all([attachmentsForAttempt(attempt.id), attemptsForQuestion(attempt.learnerId, attempt.questionId)]);
  const guidance = getMarkingGuidance(question.id);
  const names = await reviewerNames(history.flatMap((other) => other.humanReviews.map((review) => review.reviewerId)));
  const newer = supersededBy(attempt, history);
  const latest = newer ? history.find((other) => other.attemptNumber === newer) : undefined;
  const previous = history.filter((other) => other.attemptNumber < attempt.attemptNumber).reverse();
  const threads = await loadThreadsQuietly(viewer, attempt.learnerId);
  const questionReplies = threads?.replies.filter((reply) => reply.questionId === question.id) ?? [];
  const learnerName = await learnerDisplayName(attempt.learnerId);
  const replyNames = new Map([
    ...(await reviewerNames(questionReplies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId))),
    [attempt.learnerId, learnerName] as const,
  ]);
  const thread = threads
    ? buildThreadView(questionReplies, viewer.userId, threads.reads.get(question.id), replyNames, new Map(history.map((other) => [other.id, other.attemptNumber])))
    : null;

  return (
    <PageShell eyebrow={newer ? `Attempt ${attempt.attemptNumber} — superseded by attempt ${newer}` : `Attempt ${attempt.attemptNumber} — latest submission`} title={`Q${question.number}. ${question.title}`}>
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/study/review" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Review queue</Link>
        <FreshOnShow label="Check for newer submissions" />
      </div>
      {latest ? (
        <Alert tone="warning" role="alert">
          This is not Lauren’s latest answer. Attempt {latest.attemptNumber} was submitted {new Date(latest.submittedAt).toLocaleString()}.{" "}
          <Link href={`/study/review/${latest.id}`} className="font-semibold underline underline-offset-4">Review the latest attempt</Link>
        </Alert>
      ) : null}
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-xl font-semibold">Question</h2>
        <ContentBlocks blocks={question.prompt} unit={unit} />
        <p className="text-sm text-muted-foreground">
          Taught in{" "}
          {question.teachingReferences.map((reference) => (
            <Link key={`${reference.sectionId}${reference.blockId}`} className="mr-3 font-medium text-primary underline underline-offset-4" href={sectionHref(unit.id, reference.sectionId, reference.blockId)}>
              Section {unit.sections.find((section) => section.id === reference.sectionId)?.letter}
            </Link>
          ))}
        </p>
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="font-heading text-xl font-semibold">Lauren’s answer — attempt {attempt.attemptNumber}{newer ? "" : " (latest submission)"}</h2>
          {!newer && attempt.humanReviews.length === 0 ? <NewLabel>{attempt.attemptNumber > 1 ? "Revised answer — not reviewed yet" : "New answer — not reviewed yet"}</NewLabel> : null}
          <StatusBadge attempt={attempt} />
        </div>
        <p className="text-sm text-muted-foreground">Submitted {new Date(attempt.submittedAt).toLocaleString()}</p>
        <ChangedAnswerText
          attempt={attempt}
          previous={history.find((other) => other.attemptNumber === attempt.attemptNumber - 1)}
          question={question}
        />
        {photos.map((photo, index) => <PhotoLinkButton key={photo.id} attachmentId={photo.id} label={`Photo ${index + 1}`} />)}
      </section>
      {/* Both panels read from the same attempt as the answer and photos above. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="space-y-1.5 rounded-2xl border border-border bg-card p-5 shadow-2xs" aria-labelledby="support-heading">
          <h2 id="support-heading" className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Support used</h2>
          <p className="text-lg font-semibold text-foreground">{describeSupport(attempt.assistance)}</p>
        </section>
        <section className="space-y-1.5 rounded-2xl border border-border bg-card p-5 shadow-2xs" aria-labelledby="unclear-heading">
          <h2 id="unclear-heading" className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Word or phrase Lauren found unclear</h2>
          {attempt.unclearWords ? (
            <p className="whitespace-pre-wrap text-lg text-foreground">{attempt.unclearWords}</p>
          ) : (
            <p className="text-sm text-muted-foreground">None recorded</p>
          )}
        </section>
      </div>
      {previous.length > 0 ? (
        <details className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-foreground">Previous attempts — history only ({previous.length})</summary>
          <ol className="mt-3 space-y-4">
            {previous.map((older) => (
              <li key={older.id} className="space-y-2 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  Attempt {older.attemptNumber} · {new Date(older.submittedAt).toLocaleString()} · superseded by attempt {attempt.attemptNumber}
                  {" · "}support: {describeSupport(older.assistance)}
                </p>
                {older.humanReviews[0] ? <ReviewStatusBadge state={older.humanReviews[0].outcome} prefix="Reviewed then: " /> : null}
                <AnswerText attempt={older} question={question} />
                {older.humanReviews[0]?.comments ? <p className="text-sm text-muted-foreground">Feedback then: {older.humanReviews[0].comments}</p> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {guidance ? (
        <section className="space-y-2.5 rounded-2xl border border-warning-border border-l-4 border-l-warning bg-warning-surface p-6 text-warning-foreground">
          <h2 className="font-heading text-xl font-semibold">Private marking guidance</h2>
          <p>{guidance.evidenceOfUnderstanding}</p>
          {guidance.cautions.length ? <ul className="list-disc space-y-1 pl-6">{guidance.cautions.map((caution) => <li key={caution}>{caution}</li>)}</ul> : null}
        </section>
      ) : null}
      {attempt.aiFeedback.length > 0 ? (
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-xl font-semibold">AI feedback</h2>
        {attempt.aiFeedback.map((entry) => (
          <div key={entry.id} className="space-y-3 border-t border-border pt-3">
            <p className="text-sm text-muted-foreground">{statusLabel[entry.status]} · <span className="font-mono">{entry.modelId}</span> · {new Date(entry.createdAt).toLocaleString()}</p>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl bg-muted/50 p-4 font-mono text-xs">{JSON.stringify(entry.feedback, null, 2)}</pre>
            <FlagForm aiFeedbackId={entry.id} />
          </div>
        ))}
      </section>
      ) : null}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-xl font-semibold">Human reviews</h2>
        {attempt.humanReviews.length === 0 ? <ReviewStatusBadge state="awaiting_review" /> : null}
        {attempt.humanReviews.map((review) => (
          <ReviewResultPanel
            key={review.id}
            outcome={review.outcome}
            reviewerName={review.reviewerId === viewer.userId ? "you" : (names.get(review.reviewerId) ?? "a reviewer")}
            reviewedAt={review.reviewedAt}
            comments={review.comments}
          />
        ))}
        {latest ? (
          <p className="text-sm text-muted-foreground">Reviews are recorded on the latest attempt only.</p>
        ) : (
          <ReviewForm attemptId={attempt.id} isReflection={question.isReflection} />
        )}
      </section>
      {thread ? (
        <section className="space-y-2" aria-label="Conversation about this question">
          <ReplyThread
            learnerId={attempt.learnerId}
            questionId={question.id}
            attemptId={attempt.id}
            view={thread}
            label={`Reply to ${learnerName}`}
            intro={`Conversation with ${learnerName} about this question, across all attempts. Messages are separate from reviews: sending one does not record a review, change the outcome, or affect the queue. ${learnerName} never sees the private marking guidance.`}
          />
        </section>
      ) : null}
    </PageShell>
  );
}
