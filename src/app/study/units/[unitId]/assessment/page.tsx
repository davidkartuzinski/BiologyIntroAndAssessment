import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentBlocks } from "@/components/content/blocks";
import { glossaryForPage } from "@/lib/glossary/linker";
import { Citations } from "@/components/content/citations";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AnswerForm } from "@/components/attempts/answer-form";
import { AttemptHistory } from "@/components/attempts/attempt-history";
import { MarkFeedbackSeen } from "@/components/attempts/mark-seen";
import { FreshOnShow } from "@/components/fresh-on-show";
import { ReplyThread } from "@/components/replies/reply-thread";
import { NewLabel } from "@/components/new-label";
import { learnerProgress, type LearnerProgress } from "@/lib/attempts/learner-progress";
import { answerFormStart } from "@/lib/attempts/logic";
import { getViewer } from "@/lib/auth/viewer";
import {
  StoreError,
  getDrafts,
  listOwnAttachments,
  listOwnAttempts,
  maxAttachmentsPerQuestion,
  reviewerNames,
  type Attachment,
  type AttemptSummary,
  type Draft,
} from "@/lib/attempts/store";
import { getUnit, sectionHref } from "@/lib/content";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreadsQuietly, type LearnerThreads } from "@/lib/replies/store";

/** Learner view of the assessment. Uses learner content only; tutor guidance is never loaded here. */
export default async function AssessmentPage({ params }: PageProps<"/study/units/[unitId]/assessment">) {
  const viewer = await getViewer();
  const { unitId } = await params;
  const unit = getUnit(unitId);
  if (!unit) notFound();
  const { assessment } = unit;
  const { linker } = await glossaryForPage();

  // Learner work is loaded only for the learner's own verified id.
  let work: { drafts: Map<string, Draft>; attempts: AttemptSummary[]; photos: Attachment[]; progress: LearnerProgress } | null = null;
  // Reply threads: null when not set up (migration 0007) or not loadable; the rest of the page still works.
  let threads: (LearnerThreads & { names: Map<string, string> }) | null = null;
  let notice: string;
  if (viewer.role !== "learner") {
    notice = viewer.role === "reviewer"
      ? "You are signed in as the reviewer. Lauren’s answers are in the review queue."
      : "This account has no learner role, so answers cannot be saved. Ask David to set it up.";
  } else if (!isSupabaseConfigured()) {
    notice = "Demo mode: saving is not connected, so answers cannot be saved here yet.";
  } else {
    try {
      const [drafts, attempts, photos, progress] = await Promise.all([
        getDrafts(viewer.userId),
        listOwnAttempts(viewer.userId),
        listOwnAttachments(viewer.userId),
        learnerProgress(viewer, unit),
      ]);
      work = { drafts, attempts, photos, progress };
      const loaded = await loadThreadsQuietly(viewer, viewer.userId);
      if (loaded) {
        const names = await reviewerNames(loaded.replies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId));
        threads = { ...loaded, names };
      }
      notice = "Drafts save automatically a few seconds after you stop typing. Submitting never replaces an earlier attempt.";
    } catch (error) {
      notice = error instanceof StoreError ? error.message : "Your saved work could not be loaded. Please refresh the page.";
    }
  }

  // Reviews new to her on this visit (recorded as seen on load, but still labelled "New" here).
  const newFeedback = new Set(work?.progress.ok ? (work.progress.unread ?? []) : []);

  return (
    <PageShell eyebrow={unit.subtitle} title={assessment.title}>
      <Alert tone="info" role="status">{notice}</Alert>
      {work ? <FreshOnShow /> : null}
      {work?.progress.ok && work.progress.unread?.length ? <MarkFeedbackSeen reviewIds={work.progress.unread} /> : null}
      <ContentBlocks blocks={assessment.introduction} unit={unit} linker={linker} />
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-xl font-semibold">Support labels</h2>
        <ul className="max-w-[66ch] list-disc space-y-1.5 pl-6">
          {assessment.supportLabels.map((label) => <li key={label.code}><span className="font-mono font-semibold">{label.code}:</span> {label.meaning}</li>)}
        </ul>
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-xl font-semibold">Instructions used below</h2>
        <ul className="max-w-[66ch] list-disc space-y-1.5 pl-6">
          {assessment.commandWords.items.map((item) => <li key={item.word}><span className="font-semibold">{item.word}:</span> {linker.render(item.meaning)}</li>)}
        </ul>
        <p className="text-muted-foreground">These meanings are consistent with the syllabus’s command-word guidance.</p>
        <Citations citations={[{ kind: "syllabus", refId: assessment.commandWords.syllabusReferenceId }]} unit={unit} />
      </section>
      <h2 className="font-heading text-2xl font-semibold">Questions</h2>
      {assessment.questions.map((question) => {
        const questionAttempts = work?.attempts.filter((attempt) => attempt.questionId === question.id) ?? [];
        const latestAttempt = questionAttempts.reduce<AttemptSummary | null>((best, attempt) => (!best || attempt.attemptNumber > best.attemptNumber ? attempt : best), null);
        const latestReview = work?.progress.ok ? work.progress.latestReviews.get(question.id) : undefined;
        const thread = work && threads
          ? buildThreadView(
              threads.replies.filter((reply) => reply.questionId === question.id),
              viewer.userId,
              threads.reads.get(question.id),
              threads.names,
              new Map(questionAttempts.map((attempt) => [attempt.id, attempt.attemptNumber])),
            )
          : null;
        return (
        <article key={question.id} id={question.id} className="scroll-mt-20 space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="font-heading text-xl font-semibold">{question.number}. {question.title}</h3>
            {question.isReflection ? <Badge variant="secondary">Not marked right or wrong</Badge> : null}
            {latestReview && newFeedback.has(latestReview.id) ? <NewLabel>New feedback</NewLabel> : null}
            {thread?.unread ? <NewLabel>New message</NewLabel> : null}
          </div>
          <ContentBlocks blocks={question.prompt} unit={unit} linker={linker} />
          {question.parts.length > 0 ? (
            <ul className="max-w-[66ch] space-y-2 pl-1">
              {question.parts.map((part) => <li key={part.id}><span className="font-semibold">{part.label}.</span> {linker.render(part.prompt)}</li>)}
            </ul>
          ) : null}
          {question.promptAfterParts.length > 0 ? <ContentBlocks blocks={question.promptAfterParts} unit={unit} linker={linker} /> : null}
          <p className="text-sm text-muted-foreground">
            Taught in:{" "}
            {question.teachingReferences.map((reference, index) => {
              const section = unit.sections.find((candidate) => candidate.id === reference.sectionId);
              return (
                <span key={`${reference.sectionId}-${reference.blockId ?? ""}`}>
                  {index > 0 ? ", " : ""}
                  <Link className="font-medium text-primary underline underline-offset-4" href={sectionHref(unit.id, reference.sectionId, reference.blockId)}>
                    Section {section?.letter}
                  </Link>
                </span>
              );
            })}
          </p>
          {work ? (
            <>
              <AttemptHistory
                attempts={work.attempts.filter((attempt) => attempt.questionId === question.id)}
                question={question}
                attachments={work.photos}
                latestReview={latestReview}
                latestReviewIsNew={Boolean(latestReview && newFeedback.has(latestReview.id))}
                renderFeedback={(comments) => linker.render(comments)}
              />
              {thread ? (
                <ReplyThread
                  learnerId={viewer.userId}
                  questionId={question.id}
                  attemptId={latestAttempt?.id ?? null}
                  view={thread}
                  label="Reply to feedback"
                  intro="Talk with David about this question here. A reply is a message, not an answer: it does not change your submitted answer, its review or its status. To change your answer, use the answer box below."
                />
              ) : null}
              <AnswerForm
                questionId={question.id}
                questionNumber={question.number}
                parts={question.parts}
                isReflection={question.isReflection}
                hasAttempts={work.attempts.some((attempt) => attempt.questionId === question.id)}
                draft={answerFormStart(work.drafts.get(question.id))}
                previous={latestAttempt ? { answer: latestAttempt.answer, assistance: latestAttempt.assistance, unclearWords: latestAttempt.unclearWords } : null}
                draftPhotos={work.photos.filter((photo) => photo.questionId === question.id && photo.attemptId === null).map((photo) => ({ id: photo.id, createdAt: photo.createdAt }))}
                maxPhotos={maxAttachmentsPerQuestion()}
              />
            </>
          ) : null}
        </article>
        );
      })}
      <p className="max-w-[66ch] font-medium text-muted-foreground">{assessment.closingNote}</p>
    </PageShell>
  );
}
