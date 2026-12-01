import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { FreshOnShow } from "@/components/fresh-on-show";
import { ReplyThread } from "@/components/replies/reply-thread";
import { requireRole } from "@/lib/auth/viewer";
import { StoreError, listOwnAttempts, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import { assessmentHref, getCourse } from "@/lib/content";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreads, type LearnerThreads } from "@/lib/replies/store";
import { PlacementConversations, placementConversations } from "@/components/placement/placement-conversations";
import { learnerQuestions } from "@/lib/placement/store";

/**
 * Learner view of her own message threads, one per question, in one place.
 * The same threads also appear inside each question. Messages never change
 * answers, reviews, status, the queue or progress. Marking guidance is never loaded.
 */
export default async function LearnerMessagesPage() {
  const viewer = await requireRole("learner");
  const unit = getCourse().units[0];
  let threads: LearnerThreads | null = null;
  let attempts: AttemptSummary[] = [];
  let names = new Map<string, string>();
  let problem: string | null = null;
  try {
    [threads, attempts] = await Promise.all([loadThreads(viewer, viewer.userId), listOwnAttempts(viewer.userId)]);
    if (threads) names = await reviewerNames(threads.replies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId));
  } catch (error) {
    problem = error instanceof StoreError ? error.message : "Messages could not be loaded.";
  }

  const rows = threads
    ? unit.assessment.questions.map((question) => {
        const own = attempts.filter((attempt) => attempt.questionId === question.id).sort((a, b) => a.attemptNumber - b.attemptNumber);
        const view = buildThreadView(
          threads.replies.filter((reply) => reply.questionId === question.id),
          viewer.userId,
          threads.reads.get(question.id),
          names,
          new Map(own.map((attempt) => [attempt.id, attempt.attemptNumber])),
        );
        return { question, latest: own.at(-1) ?? null, view };
      })
    : [];
  const unread = rows.filter((row) => row.view.unread > 0);
  const placementLabels = threads?.replies.some((reply) => reply.questionId.startsWith("pt-"))
    ? new Map(((await learnerQuestions().catch(() => null)) ?? []).map((question) => [question.id, `Chapter ${question.chapter}, question ${question.position}`]))
    : new Map<string, string>();
  const placement = threads
    ? placementConversations(threads.replies, viewer.userId, threads.reads, (id) => placementLabels.get(id) ?? id, (id) => `/study/placement#${id}`)
    : [];

  return (
    <PageShell
      title="Messages"
      intro="Your conversations with David, one per question. Messages are not answers: they never change your submitted answers, reviews or progress."
    >
      <FreshOnShow label="Check for new messages" />
      {problem ? <p role="alert">{problem}</p> : null}
      {!problem && !threads ? <p role="status">Messages are not set up yet.</p> : null}
      {threads ? (
        unread.length ? (
          <p className="font-medium">
            New messages on:{" "}
            {unread.map((row, index) => (
              <span key={row.question.id}>
                {index > 0 ? ", " : ""}
                <a href={`#messages-${row.question.id}`} className="underline underline-offset-4">Q{row.question.number}</a>
              </span>
            ))}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">No new messages.</p>
        )
      ) : null}
      <PlacementConversations items={placement} />
      {rows.length ? (
        <ol className="space-y-3">
          {rows.map(({ question, latest, view }) => (
            <li key={question.id} id={`messages-${question.id}`} className="scroll-mt-20 space-y-2 rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Q{question.number}. {question.title}</h2>
                <Link href={`${assessmentHref(unit.id)}#${question.id}`} className="text-sm underline underline-offset-4">Open the question</Link>
              </div>
              <ReplyThread
                learnerId={viewer.userId}
                questionId={question.id}
                attemptId={latest?.id ?? null}
                view={view}
                label="Reply to feedback"
                intro="Talk with David about this question here. A reply is a message, not an answer: it does not change your submitted answer, its review or its status. To change your answer, open the question."
              />
            </li>
          ))}
        </ol>
      ) : null}
    </PageShell>
  );
}
