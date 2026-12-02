import { FreshOnShow } from "@/components/fresh-on-show";
import { PageShell } from "@/components/page-shell";
import { PlacementAnswerBox } from "@/components/placement/answer-box";
import { SubmitChapterButton } from "@/components/placement/chapter-buttons";
import { ChapterDetails } from "@/components/placement/chapter-details";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { PlacementImage } from "@/components/placement/placement-image";
import { ReplyThread } from "@/components/replies/reply-thread";
import { StoreError, getDrafts, listOwnAttempts, reviewerNames, type AttemptSummary } from "@/lib/attempts/store";
import { requireRole } from "@/lib/auth/viewer";
import { getCourse } from "@/lib/content";
import {
  answerLocked,
  chapterStatusText,
  groupBySection,
  isAnswered,
  isPlacementQuestionId,
  latestAttemptByQuestion,
  latestOutcome,
  learnerChapterStatus,
  learnerResult,
  learnerResultText,
  type LearnerQuestion,
  type PlacementAnswer,
} from "@/lib/placement/logic";
import { learnerPlacementResults } from "@/lib/placement/learner-results";
import { chapterStates, imageLinks, imagePathsOf, learnerQuestions, learnerVisibleChapters, type ChapterState } from "@/lib/placement/store";
import { buildThreadView } from "@/lib/replies/logic";
import { loadThreadsQuietly } from "@/lib/replies/store";

/**
 * Lauren's Placement Test. Uses learner-visible question fields only: no
 * tier, skill, first_principles, syllabus_ref, and never the answer key
 * (this page does not import the answer-key module). A result appears per
 * question once the chapter is submitted and David has reviewed that answer
 * (unless he withdrew it), and only as right / wrong / didn't know or an
 * outcome label — never his private notes.
 */
export default async function PlacementPage() {
  const viewer = await requireRole("learner");
  const topics = getCourse().syllabusTopics;

  let questions: LearnerQuestion[] | null = null;
  let drafts = new Map<string, { answer: PlacementAnswer }>();
  let attempts: AttemptSummary[] = [];
  let states = new Map<number, ChapterState>();
  let open = new Set<number>(); // chapters visible to her (0010); hidden by default
  let problem: string | null = null;
  try {
    const [loadedQuestions, loadedDrafts, loadedAttempts, loadedStates, loadedOpen] = await Promise.all([
      learnerQuestions(),
      getDrafts(viewer.userId),
      listOwnAttempts(viewer.userId),
      chapterStates(viewer, viewer.userId),
      learnerVisibleChapters(viewer, viewer.userId),
    ]);
    open = loadedOpen;
    // Only questions in chapters open to her are ever loaded into this page.
    questions = loadedQuestions ? loadedQuestions.filter((question) => open.has(question.chapter)) : loadedQuestions;
    drafts = loadedDrafts;
    attempts = loadedAttempts.filter((attempt) => isPlacementQuestionId(attempt.questionId));
    states = loadedStates;
  } catch (error) {
    problem = error instanceof StoreError ? error.message : "The placement test could not be loaded.";
  }

  const all = questions ?? [];
  const latest = latestAttemptByQuestion(attempts);
  const results = questions ? await learnerPlacementResults(viewer, attempts).catch(() => null) : null;
  const visible = results?.visible ?? new Map<string, string>(); // question id -> review id, results she can see
  const unseen = new Set((results?.unseen ?? []).map((entry) => entry.questionId));
  const urls = Object.fromEntries(await imageLinks(imagePathsOf(all)).catch(() => new Map<string, string>()));
  const threads = all.length ? await loadThreadsQuietly(viewer, viewer.userId) : null;
  const names = threads ? await reviewerNames(threads.replies.filter((reply) => reply.senderRole === "reviewer").map((reply) => reply.senderId)) : new Map<string, string>();

  return (
    <PageShell
      title="Placement Test"
      intro="Answer the questions in each chapter, then press “Submit chapter”. You can choose “I don't know” — that is a useful answer too. David reviews your answers and releases the results for each chapter."
    >
      <FreshOnShow label="Check for updates" />
      {problem ? <p role="alert">{problem}</p> : null}
      {!problem && questions === null ? <p role="status">The placement test is not set up yet.</p> : null}
      {!problem && questions !== null && open.size === 0 ? <p role="status">No Placement Test chapters are open for you yet. David will open them when they are ready.</p> : null}
      <ol className="space-y-3">
        {topics.filter((topic) => open.has(topic.number)).map((topic) => {
          const inChapter = all.filter((question) => question.chapter === topic.number);
          const state = states.get(topic.number) ?? { submitted: false, released: false, reopenedAt: null };
          const visibleHere = inChapter.filter((question) => visible.has(question.id));
          const newHere = inChapter.filter((question) => unseen.has(question.id));
          const answered = inChapter.filter((question) => isAnswered(drafts.get(question.id)?.answer, question)).length;
          // An answer is "submitted" (and locked) once sent on its own or with the chapter, until David reopens it.
          const lockedHere = new Set(
            inChapter.filter((question) => answerLocked(state.submitted, latest.get(question.id)?.submittedAt, state.reopenedAt)).map((question) => question.id),
          );
          const status = learnerChapterStatus(inChapter.length, answered, lockedHere.size, state.submitted, visibleHere.length);
          return (
            <li key={topic.number} id={`chapter-${topic.number}`} className="scroll-mt-20">
              <ChapterDetails
                open={status.kind === "in-progress" || newHere.length > 0}
                unseenReviewIds={newHere.map((question) => visible.get(question.id)!)}
                summary={
                  <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">{topic.number}. {topic.title}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      {newHere.length ? <NewLabel>{newHere.length} new result{newHere.length === 1 ? "" : "s"}</NewLabel> : null}
                      <span className={`rounded-full px-2 py-0.5 text-sm ${status.kind === "results" || status.kind === "partial" ? "bg-green-100 text-green-950" : status.kind === "submitted" ? "bg-sky-100 text-sky-950" : "bg-muted text-foreground"}`}>
                        {chapterStatusText(status)}
                      </span>
                    </span>
                  </summary>
                }
              >
                {inChapter.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">Questions for this chapter have not been added yet.</p>
                ) : (
                  <div className="mt-4 space-y-6">
                    {groupBySection(inChapter).map(({ type, heading, questions: section }) => {
                      return (
                        <section key={type} className="space-y-4">
                          <h3 className="text-lg font-semibold">{heading}</h3>
                          {section.map((question) => {
                            const draft = drafts.get(question.id)?.answer;
                            const submitted = latest.get(question.id);
                            // Only the outcome of a visible result is used: never the key or David's note.
                            const result = visible.has(question.id) ? learnerResult(question.type, submitted?.answer, latestOutcome(submitted)) : null;
                            const thread = threads
                              ? buildThreadView(
                                  threads.replies.filter((reply) => reply.questionId === question.id),
                                  viewer.userId,
                                  threads.reads.get(question.id),
                                  names,
                                  new Map(attempts.filter((attempt) => attempt.questionId === question.id).map((attempt) => [attempt.id, attempt.attemptNumber])),
                                )
                              : null;
                            return (
                              <article key={question.id} id={question.id} className={`scroll-mt-20 space-y-3 rounded-lg border p-4 ${unseen.has(question.id) ? NEW_OUTLINE : ""}`}>
                                <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-muted-foreground">
                                  Question {question.position}
                                  {unseen.has(question.id) ? <NewLabel>New result</NewLabel> : null}
                                  {thread?.unread ? <NewLabel>New message</NewLabel> : null}
                                </p>
                                <p className="whitespace-pre-wrap">{question.prompt}</p>
                                {question.image ? <PlacementImage image={question.image} url={urls[question.image.path]} /> : null}
                                <PlacementAnswerBox question={question} initial={(lockedHere.has(question.id) ? submitted?.answer : draft) ?? draft ?? null} imageUrls={urls} locked={lockedHere.has(question.id)} />
                                {result ? (
                                  <p className="flex w-fit flex-wrap items-center gap-2 rounded-md border-2 border-foreground/60 px-3 py-1 font-medium" role="status">
                                    {learnerResultText(result)}
                                    {result.kind === "label" && result.message ? <span className="w-full text-sm font-normal">{result.message}</span> : null}

                                  </p>
                                ) : null}
                                {thread ? (
                                  <ReplyThread
                                    learnerId={viewer.userId}
                                    questionId={question.id}
                                    attemptId={submitted?.id ?? null}
                                    view={thread}
                                    label="Message David"
                                    intro="Ask David about this question here. A message is not an answer and does not change your answer."
                                  />
                                ) : null}
                              </article>
                            );
                          })}
                        </section>
                      );
                    })}
                    {state.submitted ? (
                      <p className="text-sm text-muted-foreground">
                        {visibleHere.length === inChapter.length
                          ? "All results for this chapter are shown."
                          : "Submitted. Each result appears here as soon as David has reviewed that answer."}
                      </p>
                    ) : (
                      // Optional final step: each answer can already be submitted on its own.
                      <SubmitChapterButton
                        chapter={topic.number}
                        unanswered={inChapter.filter((question) => !isAnswered(drafts.get(question.id)?.answer, question)).map((question) => question.position)}
                      />
                    )}
                  </div>
                )}
              </ChapterDetails>
            </li>
          );
        })}
      </ol>
    </PageShell>
  );
}
