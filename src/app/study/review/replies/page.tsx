import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { FreshOnShow } from "@/components/fresh-on-show";
import { ReplyThread } from "@/components/replies/reply-thread";
import { Alert } from "@/components/ui/alert";
import { requireRole } from "@/lib/auth/viewer";
import { StoreError, learnerDisplayName, reviewQueue, reviewableLearners, reviewerNames } from "@/lib/attempts/store";
import { getCourse } from "@/lib/content";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreads } from "@/lib/replies/store";
import { PlacementConversations, placementConversations, type PlacementConversation } from "@/components/placement/placement-conversations";
import { reviewerQuestions } from "@/lib/placement/store";

/**
 * Reviewer view of every reply thread for each assigned learner, including
 * questions with no submission yet. Separate from the review queue: nothing
 * here changes reviews, outcomes, the queue or its counts.
 */
export default async function RepliesPage() {
  const viewer = await requireRole("reviewer");
  const unit = getCourse().units[0];
  let problem: string | null = null;
  let learners: { id: string; name: string; notSetUp: boolean; sections: React.ReactNode[]; unread: { number: number; title: string; id: string }[]; placement: PlacementConversation[] }[] = [];
  const placementQuestions = await reviewerQuestions(viewer).catch(() => null);
  const placementLabel = new Map((placementQuestions ?? []).map((question) => [question.id, `Placement · Ch ${question.chapter} · Q${question.position}`]));
  try {
    const [ids, allAttempts] = await Promise.all([reviewableLearners(viewer.userId), reviewQueue(viewer.userId)]);
    learners = await Promise.all(
      ids.map(async (learnerId) => {
        const [threads, name] = await Promise.all([loadThreads(viewer, learnerId), learnerDisplayName(learnerId)]);
        if (!threads) return { id: learnerId, name, notSetUp: true, sections: [], unread: [], placement: [] };
        const names = new Map([...(await reviewerNames(threads.replies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId))), [learnerId, name] as const]);
        const unread: { number: number; title: string; id: string }[] = [];
        const sections = unit.assessment.questions.map((question) => {
            const attempts = allAttempts
              .filter((attempt) => attempt.learnerId === learnerId && attempt.questionId === question.id)
              .sort((a, b) => a.attemptNumber - b.attemptNumber);
            const latest = attempts.at(-1);
            const view = buildThreadView(
              threads.replies.filter((reply) => reply.questionId === question.id),
              viewer.userId,
              threads.reads.get(question.id),
              names,
              new Map(attempts.map((attempt) => [attempt.id, attempt.attemptNumber])),
            );
            if (view.unread) unread.push({ number: question.number, title: question.title, id: `${learnerId}-${question.id}` });
            return (
              <li key={question.id} id={`${learnerId}-${question.id}`} className="scroll-mt-20 space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-xl font-semibold">Q{question.number}. {question.title}</h3>
                  {latest ? (
                    <Link href={`/study/review/${latest.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">Open the answer and review (attempt {latest.attemptNumber})</Link>
                  ) : (
                    <span className="text-sm text-muted-foreground">No answer submitted yet</span>
                  )}
                </div>
                <ReplyThread
                  learnerId={learnerId}
                  questionId={question.id}
                  attemptId={latest?.id ?? null}
                  view={view}
                  label={`Reply to ${name}`}
                  intro={`Conversation with ${name} about this question. Messages are not reviews and do not affect the queue.`}
                />
              </li>
            );
          });
        unread.sort((a, b) => a.number - b.number);
        const latestAttemptId = (questionId: string) =>
          allAttempts.filter((attempt) => attempt.learnerId === learnerId && attempt.questionId === questionId).sort((a, b) => b.attemptNumber - a.attemptNumber)[0]?.id;
        const placement = placementConversations(threads.replies, viewer.userId, threads.reads, (id) => placementLabel.get(id) ?? id, (id) => {
          const attemptId = latestAttemptId(id);
          return attemptId ? `/study/review/${attemptId}` : "/study/review/placement";
        });
        return { id: learnerId, name, notSetUp: false, sections, unread, placement };
      }),
    );
  } catch (error) {
    problem = error instanceof StoreError ? error.message : "Messages could not be loaded.";
  }

  const notSetUp = learners.some((learner) => learner.notSetUp);

  return (
    <PageShell
      title="Messages"
      intro="Conversations with each learner, one per question. These are messages, not answers or reviews, and they are kept separate from the review queue."
    >
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/study/review" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Review queue</Link>
        <FreshOnShow label="Check for new messages" />
      </div>
      {problem ? <Alert tone="error" role="alert">{problem}</Alert> : null}
      {notSetUp ? <Alert tone="info" role="status">Messages are not set up yet. Apply database migration 0007 to turn them on.</Alert> : null}
      {!problem && learners.length === 0 ? <p className="text-muted-foreground">No learners are assigned to you, or a learner has not allowed reviewer access.</p> : null}
      {learners.map((learner) =>
        learner.sections.length ? (
          <section key={learner.id} className="space-y-4">
            <h2 className="font-heading text-2xl font-semibold">{learner.name}</h2>
            {learner.unread.length ? (
              <Alert tone="info">
                <span className="font-semibold">New messages on: </span>
                {learner.unread.map((item, index) => (
                  <span key={item.id}>
                    {index > 0 ? ", " : ""}
                    <a href={`#${item.id}`} className="font-semibold underline underline-offset-4">Q{item.number}</a>
                  </span>
                ))}
              </Alert>
            ) : (
              <p className="text-sm text-muted-foreground">No new messages.</p>
            )}
            <PlacementConversations items={learner.placement} />
            <ol className="space-y-4">{learner.sections}</ol>
          </section>
        ) : null,
      )}
    </PageShell>
  );
}
