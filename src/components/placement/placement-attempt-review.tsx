import Link from "next/link";
import { DESCRIPTOR_LABELS } from "@/lib/attempts/logic";
import { notFound } from "next/navigation";
import { ReviewResultPanel, ReviewStatusBadge } from "@/components/attempts/review-status";
import { ReviewForm } from "@/components/attempts/review-forms";
import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { PlacementImage } from "@/components/placement/placement-image";
import { ResultVisibilityButton } from "@/components/placement/review-buttons";
import { NewLabel } from "@/components/new-label";
import { ReplyThread } from "@/components/replies/reply-thread";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { attemptsForQuestion, learnerDisplayName, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import { supersededBy } from "@/lib/attempts/progress";
import { testAccountIds } from "@/lib/auth/test-accounts";
import type { Viewer } from "@/lib/auth/viewer";
import { answerKeys } from "@/lib/placement/answer-keys";
import { describeAnswer, keyMatch, resultVisible } from "@/lib/placement/logic";
import { imageLinks, imagePathsOf, resultEvents, reviewerQuestions } from "@/lib/placement/store";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreadsQuietly } from "@/lib/replies/store";

/**
 * Reviewer page for one Placement Test attempt (the attempt access check has
 * already passed). Shows the key, the "matches the key" hint and a review
 * form whose note is private. Reviewer-only: never used by learner pages.
 */
export async function PlacementAttemptReview({ viewer, attempt }: { viewer: Viewer; attempt: AttemptSummary }) {
  const question = (await reviewerQuestions(viewer))?.find((candidate) => candidate.id === attempt.questionId);
  if (!question) notFound();
  const [keys, history, learnerName, tests, urls, threads, events] = await Promise.all([
    answerKeys(viewer, [{ id: question.id, version: question.version }]),
    attemptsForQuestion(attempt.learnerId, attempt.questionId),
    learnerDisplayName(attempt.learnerId),
    testAccountIds([attempt.learnerId]),
    imageLinks(imagePathsOf([question])).catch(() => new Map<string, string>()),
    loadThreadsQuietly(viewer, attempt.learnerId),
    resultEvents(viewer, attempt.learnerId),
  ]);
  const visible = resultVisible(attempt.humanReviews, events.get(attempt.id) ?? []);
  const key = keys.get(question.id);
  const names = await reviewerNames(history.flatMap((other) => other.humanReviews.map((review) => review.reviewerId)));
  const newer = supersededBy(attempt, history);
  const latest = newer ? history.find((other) => other.attemptNumber === newer) : undefined;
  const replies = threads?.replies.filter((reply) => reply.questionId === question.id) ?? [];
  const thread = threads
    ? buildThreadView(replies, viewer.userId, threads.reads.get(question.id), new Map([...names, [attempt.learnerId, learnerName] as const]), new Map(history.map((other) => [other.id, other.attemptNumber])))
    : null;

  return (
    <PageShell
      eyebrow={`Placement Test · Chapter ${question.chapter} · attempt ${attempt.attemptNumber}${newer ? ` — superseded by attempt ${newer}` : ""}`}
      title={`Ch ${question.chapter} · Q${question.position}`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/study/review/placement" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">← Placement Results</Link>
        <Link href="/study/review" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">Review queue</Link>
        <FreshOnShow label="Check for newer submissions" />
      </div>
      {tests.has(attempt.learnerId) ? <Badge variant="warning">Test account</Badge> : null}
      {latest ? (
        <Alert tone="warning" role="alert">
          This is not the latest answer.{" "}
          <Link href={`/study/review/${latest.id}`} className="font-semibold underline underline-offset-4">
            Review attempt {latest.attemptNumber}
          </Link>
        </Alert>
      ) : null}
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="font-mono">{question.id}</span>
          <span>{question.type.replace("_", " ")}</span>
          <span>Tier: {question.tier}</span>
          <span>Skill: {question.skill}</span>
          <span className="font-mono">Syllabus {question.syllabusRef}</span>
          {question.firstPrinciples ? <span>First principles</span> : null}
          <span className="font-mono">v{question.version} / answered v{attempt.questionVersion}</span>
        </p>
        <p className="max-w-[66ch] whitespace-pre-wrap">{question.prompt}</p>
        {question.image ? <PlacementImage image={question.image} url={urls.get(question.image.path)} /> : null}
        {question.type === "multiple_choice" ? (
          <ul className="space-y-2">
            {(question.options ?? []).map((option) => (
              <li key={option.id} className={option.id === key?.correctOption ? "font-semibold text-success-foreground" : undefined}>
                {option.id}) {option.text ?? "(picture)"} {option.id === key?.correctOption ? "✓ correct" : ""}
                {option.image ? <PlacementImage image={option.image} url={urls.get(option.image.path)} small /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="flex flex-wrap items-center gap-2.5 font-heading text-xl font-semibold">
          {learnerName}&apos;s answer — attempt {attempt.attemptNumber}
          {!latest && attempt.humanReviews.length === 0 ? <NewLabel>New answer — not reviewed yet</NewLabel> : null}
        </h2>
        <p className="text-sm text-muted-foreground">Submitted {new Date(attempt.submittedAt).toLocaleString()}</p>
        <p className="max-w-[66ch] whitespace-pre-wrap text-lg">{describeAnswer(question, attempt.answer)}</p>
        {question.type === "multiple_choice" ? (
          <Badge variant="outline">
            {{ matches: "Matches the key", "does-not-match": "Does not match the key", "didnt-know": "Chose “I don't know”", "no-answer": "No choice" }[keyMatch(attempt.answer, key)]}
          </Badge>
        ) : null}
      </section>
      {key ? (
        <section className="space-y-2 rounded-2xl border border-warning-border border-l-4 border-l-warning bg-warning-surface p-6 text-sm text-warning-foreground">
          <h2 className="font-heading text-xl font-semibold">Private key — never shown to Lauren</h2>
          <p><span className="font-semibold">Model answer:</span> {key.modelAnswer}</p>
          <ul className="list-disc space-y-1 pl-6">{key.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
          {key.misconceptions.length ? <p><span className="font-semibold">Misconceptions:</span> {key.misconceptions.join(" · ")}</p> : null}
          <p><span className="font-semibold">{DESCRIPTOR_LABELS.clear}:</span> {key.descriptors.clear}</p>
          <p><span className="font-semibold">{DESCRIPTOR_LABELS.developing}:</span> {key.descriptors.developing}</p>
          <p><span className="font-semibold">{DESCRIPTOR_LABELS.revisit}:</span> {key.descriptors.revisit}</p>
          <p><span className="font-semibold">Teaching note:</span> {key.teachingNote}</p>
        </section>
      ) : null}
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-xl font-semibold">Your review</h2>
        <p className="text-sm text-muted-foreground">
          When you save a review, {learnerName} sees it straight away (if this chapter is visible to her) — only{" "}
          {question.type === "multiple_choice" ? "right / wrong / didn't know" : "the outcome label"}. Your note stays private.
        </p>
        {attempt.humanReviews.length ? (
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={visible ? "success" : "warning"}>{visible ? `Visible to ${learnerName}` : "Withdrawn — hidden from her"}</Badge>
            {latest ? null : <ResultVisibilityButton attemptId={attempt.id} visible={visible} />}
          </div>
        ) : null}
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
        {latest ? <p className="text-sm text-muted-foreground">Reviews are recorded on the latest attempt only.</p> : <ReviewForm attemptId={attempt.id} isReflection={false} placement={question.type === "multiple_choice" ? "multiple_choice" : "other"} />}
      </section>
      {thread ? (
        <ReplyThread
          learnerId={attempt.learnerId}
          questionId={question.id}
          attemptId={attempt.id}
          view={thread}
          label={`Message ${learnerName}`}
          intro={`Messages about this placement question. ${learnerName} sees what you write here straight away — do not reveal the answer before you release results.`}
        />
      ) : null}
    </PageShell>
  );
}
