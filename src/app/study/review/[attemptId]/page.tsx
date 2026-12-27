import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerKey } from "@/components/attempts/answer-key";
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
import { attachmentsForAttempt, attemptForReviewer, attemptsForQuestion, learnerDisplayName, reviewQueue, reviewerNames } from "@/lib/attempts/store";
import { ReplyThread } from "@/components/replies/reply-thread";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreadsQuietly } from "@/lib/replies/store";
import { statusLabel } from "@/lib/attempts/logic";
import { placeInQueue, supersededBy } from "@/lib/attempts/progress";
import { sectionHref } from "@/lib/content";
import { findQuestion } from "@/lib/content/questions";
import { getMarkingGuidance } from "@/lib/content/tutor-guide";
import { PlacementAttemptReview } from "@/components/placement/placement-attempt-review";
import { NewLabel } from "@/components/new-label";
import { LessonAttemptReview } from "@/components/lessons/lesson-attempt-review";
import { isLessonQuestionId } from "@/lib/lessons/answers.ts";
import { isPlacementQuestionId } from "@/lib/placement/logic";

export default async function ReviewDetailPage({ params }: PageProps<"/study/review/[attemptId]">) {
  const viewer = await requireRole("reviewer");
  const { attemptId } = await params;
  const attempt = await attemptForReviewer(viewer.userId, attemptId);
  if (!attempt) notFound(); // also covers "not assigned to you", so existence is not revealed
  if (isPlacementQuestionId(attempt.questionId)) return <PlacementAttemptReview viewer={viewer} attempt={attempt} />;
  if (isLessonQuestionId(attempt.questionId)) return <LessonAttemptReview viewer={viewer} attempt={attempt} />;
  const found = findQuestion(attempt.questionId);
  if (!found) notFound();
  const { unit, question } = found;
  const [photos, history, queue, learnerName] = await Promise.all([
    attachmentsForAttempt(attempt.id),
    attemptsForQuestion(attempt.learnerId, attempt.questionId),
    reviewQueue(viewer.userId),
    learnerDisplayName(attempt.learnerId),
  ]);
  const guidance = getMarkingGuidance(question.id);
  const names = await reviewerNames(history.flatMap((other) => other.humanReviews.map((review) => review.reviewerId)));
  const newer = supersededBy(attempt, history);
  const latest = newer ? history.find((other) => other.attemptNumber === newer) : undefined;
  const previous = history.filter((other) => other.attemptNumber < attempt.attemptNumber).reverse();
  const threads = await loadThreadsQuietly(viewer, attempt.learnerId);
  const questionReplies = threads?.replies.filter((reply) => reply.questionId === question.id) ?? [];
  const replyNames = new Map([
    ...(await reviewerNames(questionReplies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId))),
    [attempt.learnerId, learnerName] as const,
  ]);
  const thread = threads
    ? buildThreadView(questionReplies, viewer.userId, threads.reads.get(question.id), replyNames, new Map(history.map((other) => [other.id, other.attemptNumber])))
    : null;

  // Where this answer stands among those still to review, and which one comes after it.
  const { place, total, nextId } = placeInQueue(queue.filter((other) => !isPlacementQuestionId(other.questionId)), attempt.id);
  const nextHref = nextId ? `/study/review/${nextId}` : null;

  return (
    <PageShell layout="wide" eyebrow={newer ? `Question ${question.number}, attempt ${attempt.attemptNumber}, replaced by attempt ${newer}` : `Question ${question.number}, attempt ${attempt.attemptNumber}`} title={question.title}>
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
        <div className="space-y-8">
          <section aria-label="Question" className="space-y-3">
            <ContentBlocks blocks={question.prompt} unit={unit} />
            <p className="text-xs text-muted-foreground">
              Taught in{" "}
              {question.teachingReferences.map((reference, index) => (
                <span key={`${reference.sectionId}${reference.blockId}`}>
                  {index > 0 ? ", " : ""}
                  <Link className="font-medium text-primary underline underline-offset-4" href={sectionHref(unit.id, reference.sectionId, reference.blockId)}>
                    Section {unit.sections.find((section) => section.id === reference.sectionId)?.letter}
                  </Link>
                </span>
              ))}
            </p>
          </section>
          {/* The answer, photos, support and unclear words all come from this one attempt. */}
          <section aria-labelledby="answer-heading" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 id="answer-heading" className="font-sans text-sm font-bold">{learnerName}’s answer</h2>
              {!newer && attempt.humanReviews.length === 0 ? <NewLabel>{attempt.attemptNumber > 1 ? "Revised answer — not reviewed yet" : "New answer — not reviewed yet"}</NewLabel> : <StatusBadge attempt={attempt} />}
            </div>
            <ChangedAnswerText
              attempt={attempt}
              previous={history.find((other) => other.attemptNumber === attempt.attemptNumber - 1)}
              question={question}
            />
            {photos.map((photo, index) => <PhotoLinkButton key={photo.id} attachmentId={photo.id} label={`Photo ${index + 1}`} />)}
            <dl className="grid gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground sm:grid-cols-[auto_1fr]">
              <dt className="font-semibold">Submitted</dt>
              <dd>{new Date(attempt.submittedAt).toLocaleString()}</dd>
              <dt className="font-semibold">Support used</dt>
              <dd>{describeSupport(attempt.assistance)}</dd>
              <dt className="font-semibold">Unclear words</dt>
              <dd className="whitespace-pre-wrap">{attempt.unclearWords || "None recorded"}</dd>
            </dl>
          </section>
        </div>
        <AnswerKey guidance={guidance} />
      </div>
      {previous.length > 0 ? (
        <details className="border-y border-border">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-foreground">Previous attempts ({previous.length})</summary>
          <ol className="space-y-4 pb-5">
            {previous.map((older) => (
              <li key={older.id} className="space-y-2 border-t border-border pt-4">
                <p className="text-sm text-muted-foreground">
                  Attempt {older.attemptNumber}, {new Date(older.submittedAt).toLocaleString()}. Support: {describeSupport(older.assistance)}
                </p>
                {older.humanReviews[0] ? <ReviewStatusBadge state={older.humanReviews[0].outcome} prefix="Reviewed then: " /> : null}
                <AnswerText attempt={older} question={question} />
                {older.humanReviews[0]?.comments ? <p className="text-sm text-muted-foreground">Feedback then: {older.humanReviews[0].comments}</p> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {attempt.aiFeedback.length > 0 ? (
      <section className="space-y-3 border-t border-border pt-5">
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
      <section aria-label="Human reviews" className="space-y-5">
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
          <ReviewForm attemptId={attempt.id} isReflection={question.isReflection} learnerName={learnerName} nextHref={nextHref} />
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
