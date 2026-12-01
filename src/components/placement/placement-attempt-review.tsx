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
import { attemptsForQuestion, learnerDisplayName, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import { supersededBy } from "@/lib/attempts/progress";
import { testAccountIds } from "@/lib/auth/test-accounts";
import type { Viewer } from "@/lib/auth/viewer";
import { answerKeys } from "@/lib/placement/answer-keys";
import { describeAnswer, keyMatch, resultVisible } from "@/lib/placement/logic";
import { chapterStates, imageLinks, imagePathsOf, resultEvents, reviewerQuestions } from "@/lib/placement/store";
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
  const [keys, history, learnerName, tests, urls, threads, states, events] = await Promise.all([
    answerKeys(viewer, [{ id: question.id, version: question.version }]),
    attemptsForQuestion(attempt.learnerId, attempt.questionId),
    learnerDisplayName(attempt.learnerId),
    testAccountIds([attempt.learnerId]),
    imageLinks(imagePathsOf([question])).catch(() => new Map<string, string>()),
    loadThreadsQuietly(viewer, attempt.learnerId),
    chapterStates(viewer, attempt.learnerId),
    resultEvents(viewer, attempt.learnerId),
  ]);
  const submitted = states.get(question.chapter)?.submitted ?? false;
  const visible = resultVisible(submitted, attempt.humanReviews, events.get(attempt.id) ?? []);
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
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/study/review/placement" className="underline underline-offset-4">← Placement Results</Link>
        <Link href="/study/review" className="underline underline-offset-4">Review queue</Link>
        <FreshOnShow label="Check for newer submissions" />
      </div>
      {tests.has(attempt.learnerId) ? <p className="w-fit rounded-full border border-dashed px-3 py-1 text-sm">Test account</p> : null}
      {latest ? (
        <p role="alert" className="rounded-lg border border-amber-500/50 bg-amber-50 px-4 py-3">
          This is not the latest answer. <Link href={`/study/review/${latest.id}`} className="font-medium underline underline-offset-4">Review attempt {latest.attemptNumber}</Link>
        </p>
      ) : null}
      <section className="space-y-2 rounded-xl border p-5">
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span>{question.type.replace("_", " ")}</span>
          <span>Tier: {question.tier}</span>
          <span>Skill: {question.skill}</span>
          <span>Syllabus {question.syllabusRef}</span>
          {question.firstPrinciples ? <span>First principles</span> : null}
          <span>Question v{question.version}; answered against v{attempt.questionVersion}</span>
        </p>
        <p className="whitespace-pre-wrap">{question.prompt}</p>
        {question.image ? <PlacementImage image={question.image} url={urls.get(question.image.path)} /> : null}
        {question.type === "multiple_choice" ? (
          <ul className="space-y-1">
            {(question.options ?? []).map((option) => (
              <li key={option.id} className={option.id === key?.correctOption ? "font-semibold" : undefined}>
                {option.id}) {option.text ?? "(picture)"} {option.id === key?.correctOption ? "✓ correct" : ""}
                {option.image ? <PlacementImage image={option.image} url={urls.get(option.image.path)} small /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className="space-y-2 rounded-xl border p-5">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {learnerName}&apos;s answer — attempt {attempt.attemptNumber}
          {!latest && attempt.humanReviews.length === 0 ? <NewLabel>New answer — not reviewed yet</NewLabel> : null}
        </h2>
        <p className="text-sm">Submitted {new Date(attempt.submittedAt).toLocaleString()}</p>
        <p className="whitespace-pre-wrap text-lg">{describeAnswer(question, attempt.answer)}</p>
        {question.type === "multiple_choice" ? (
          <p className="w-fit rounded border px-2 py-0.5 text-sm">
            {{ matches: "Matches the key", "does-not-match": "Does not match the key", "didnt-know": "Chose “I don't know”", "no-answer": "No choice" }[keyMatch(attempt.answer, key)]}
          </p>
        ) : null}
      </section>
      {key ? (
        <section className="space-y-1 rounded-xl border border-amber-500/50 p-5 text-sm">
          <h2 className="text-lg font-semibold">Private key — never shown to Lauren</h2>
          <p><span className="font-medium">Model answer:</span> {key.modelAnswer}</p>
          <ul className="list-disc pl-6">{key.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
          {key.misconceptions.length ? <p><span className="font-medium">Misconceptions:</span> {key.misconceptions.join(" · ")}</p> : null}
          <p><span className="font-medium">{DESCRIPTOR_LABELS.clear}:</span> {key.descriptors.clear}</p>
          <p><span className="font-medium">{DESCRIPTOR_LABELS.developing}:</span> {key.descriptors.developing}</p>
          <p><span className="font-medium">{DESCRIPTOR_LABELS.revisit}:</span> {key.descriptors.revisit}</p>
          <p><span className="font-medium">Teaching note:</span> {key.teachingNote}</p>
        </section>
      ) : null}
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-lg font-semibold">Your review</h2>
        <p className="text-sm text-muted-foreground">
          When you save a review, {learnerName} sees it straight away{submitted ? "" : ` (once Chapter ${question.chapter} is submitted)`} — only{" "}
          {question.type === "multiple_choice" ? "right / wrong / didn't know" : "the outcome label"}. Your note stays private.
        </p>
        {submitted && attempt.humanReviews.length ? (
          <div className="flex flex-wrap items-start gap-3">
            <p className="w-fit rounded border px-2 py-0.5 text-sm">{visible ? `Visible to ${learnerName}` : "Withdrawn — hidden from her"}</p>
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
        {latest ? <p className="text-sm">Reviews are recorded on the latest attempt only.</p> : <ReviewForm attemptId={attempt.id} isReflection={false} placement={question.type === "multiple_choice" ? "multiple_choice" : "other"} />}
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
