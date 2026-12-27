import Link from "next/link";
import { DemoBanner } from "@/components/demo-banner";
import { PageShell } from "@/components/page-shell";
import { ReviewStatusBadge } from "@/components/attempts/review-status";
import { FreshOnShow } from "@/components/fresh-on-show";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { assessmentHref, getCourse, sectionHref, unitHref } from "@/lib/content";
import { getServiceStatus } from "@/lib/env/services";
import { getViewer } from "@/lib/auth/viewer";
import { mailRule } from "@/lib/coaching/rules.ts";
import { learnerProgress } from "@/lib/attempts/learner-progress";
import { reviewQueueItems } from "@/lib/attempts/progress";
import { reviewQueue } from "@/lib/attempts/store";
import { findQuestion } from "@/lib/content/questions";
import { LessonList } from "@/components/lessons/lesson-list";
import { SubjectRequests } from "@/components/subjects/subject-requests";
import { listAllPublished, listPublished } from "@/lib/lessons/published";
import { askable, NO_SUBJECTS, subjectName } from "@/lib/subjects/rules.ts";
import { canStudy, getAccess } from "@/lib/subjects/store";
import { unreadReplySummary } from "@/lib/replies/store";

export default async function DashboardPage() {
  const viewer = await getViewer();
  const course = getCourse();
  const unit = course.units[0];
  const status = getServiceStatus();
  const [progress, lessons] = await Promise.all([learnerProgress(viewer, unit), listPublished(viewer).catch(() => [])]);
  const biology = await canStudy(viewer, "biology");
  // Only a student asks for subjects. Staff have all of them.
  const access = viewer.role === "learner" ? await getAccess(viewer.userId).catch(() => null) : null;
  const more = askable(access ?? NO_SUBJECTS, access ? (await listAllPublished().catch(() => [])).map((lesson) => lesson.subject) : []);
  const awaitingReview =
    viewer.role === "reviewer" && status.supabase
      ? await reviewQueue(viewer.userId)
          .then((attempts) => reviewQueueItems(attempts).filter((item) => item.pending).length)
          .catch(() => null)
      : null;

  const replies = await unreadReplySummary(viewer);
  const firstReplyQuestion = replies?.questionIds
    .map((id) => findQuestion(id)?.question)
    .filter((question) => question !== undefined)
    .sort((a, b) => a.number - b.number)[0];

  return (
    <PageShell eyebrow={biology ? course.qualification : undefined} title="Dashboard">
      <DemoBanner />
      {viewer.role === "learner" && !access ? <Alert tone="error" role="alert">Your subjects could not be loaded. Reload the page to try again.</Alert> : null}
      {access && (access.subjects.length === 0 || more.length > 0) ? (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs" aria-labelledby="more-subjects-heading">
          <h2 id="more-subjects-heading" className="font-heading text-2xl font-semibold text-foreground">{access.subjects.length === 0 ? "Choose a subject" : "More subjects"}</h2>
          <p>Ask for the subject you want to study. Your teacher then decides.</p>
          <SubjectRequests subjects={more.map((id) => ({ id, name: subjectName(id), asked: access.asked.includes(id) }))} />
        </section>
      ) : null}
      {biology ? (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="font-heading text-2xl font-semibold text-foreground">Next study step</h2>
          <p className="max-w-[66ch]">
            Start with {unit.subtitle.toLowerCase()}, Section {unit.sections[0].letter}: {unit.sections[0].title}
          </p>
          <p className="text-sm text-muted-foreground">
            Lessons can be studied in any order; this suggests the first section.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Button asChild>
              <Link href={sectionHref(unit.id, unit.sections[0].id)}>Open Section {unit.sections[0].letter}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={unitHref(unit.id)}>Unit overview</Link>
            </Button>
          </div>
        </section>
      ) : null}
      {lessons.length > 0 ? (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="font-heading text-2xl font-semibold text-foreground">Lessons</h2>
          <LessonList lessons={lessons} />
        </section>
      ) : null}
      {viewer.role === "reviewer" ? (
        <section className="space-y-4 rounded-2xl border border-info-border border-l-4 border-l-info bg-info-surface p-6 text-info-foreground shadow-2xs" aria-labelledby="awaiting-heading">
          <h2 id="awaiting-heading" className="font-heading text-2xl font-semibold">Awaiting review</h2>
          {awaitingReview === null ? (
            <p>The queue count is unavailable right now.</p>
          ) : awaitingReview === 0 ? (
            <p>No submissions awaiting review.</p>
          ) : (
            <p className="text-lg font-semibold">
              {awaitingReview} question{awaitingReview === 1 ? "" : "s"} from Lauren awaiting review
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild>
              <Link href="/study/review">Open the review queue</Link>
            </Button>
            <FreshOnShow label="Check for new submissions" />
          </div>
        </section>
      ) : null}
      {replies ? (
        // Replies are messages, not answers or reviews: shown apart from the review and queue counts.
        <section className="space-y-3 rounded-2xl border border-primary/30 bg-primary-soft/60 p-6 text-foreground shadow-2xs" aria-labelledby="messages-heading">
          <h2 id="messages-heading" className="font-heading text-2xl font-semibold">Messages</h2>
          {replies.total === 0 ? (
            <p className="text-muted-foreground">No new messages.</p>
          ) : (
            <p className="text-lg font-semibold">
              {replies.total} new message{replies.total === 1 ? "" : "s"} {viewer.role === "reviewer" ? "from Lauren" : "from David"}
            </p>
          )}
          {viewer.role === "reviewer" ? (
            <Link href="/study/review/replies" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Open messages</Link>
          ) : replies.total > 0 && firstReplyQuestion ? (
            <Link href={`${assessmentHref(unit.id)}#${firstReplyQuestion.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
              Open Question {firstReplyQuestion.number}
            </Link>
          ) : null}
        </section>
      ) : null}
      {biology && progress.ok ? (
        <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="font-heading text-2xl font-semibold">Your progress</h2>
          <p className="font-medium">
            {progress.summary.submitted} of {progress.summary.total} questions submitted
          </p>
          <ul className="flex flex-wrap gap-2.5" aria-label="Question status counts">
            <li><ReviewStatusBadge state="awaiting_review" prefix={`${progress.summary.awaitingReview} · `} /></li>
            {(["clear", "developing", "revisit", "not_assessed", "reflection_noted"] as const).map((outcome) => {
              const count = progress.rows.filter((row) => row.state === "reviewed" && row.outcome === outcome).length;
              return count ? <li key={outcome}><ReviewStatusBadge state={outcome} prefix={`${count} · Reviewed: `} /></li> : null;
            })}
          </ul>
          {progress.unread?.length ? (
            <p className="font-semibold text-primary">
              You have {progress.unread.length} new review{progress.unread.length === 1 ? "" : "s"} to read.
            </p>
          ) : null}
          <p className="text-sm text-muted-foreground">You can keep studying while answers await review.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/study/progress" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">See progress and feedback</Link>
            <FreshOnShow />
          </div>
        </section>
      ) : null}
      {biology ? (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="font-heading text-2xl font-semibold">{unit.title}</h2>
          <ol className="divide-y divide-border">
            {unit.sections.map((section) => (
              <li key={section.id}>
                <Link className="flex min-h-11 items-center py-2 font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary" href={sectionHref(unit.id, section.id)}>
                  Section {section.letter}: {section.title}
                </Link>
              </li>
            ))}
            <li>
              <Link className="flex min-h-11 items-center py-2 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary" href={assessmentHref(unit.id)}>
                {unit.assessment.title}
              </Link>
            </li>
          </ol>
        </section>
      ) : null}
      <section className="space-y-2.5 rounded-2xl border border-border bg-surface p-6 text-sm text-muted-foreground">
        <h2 className="font-heading text-lg font-semibold text-foreground">Pilot status</h2>
        <p>Only the introductory unit is loaded. Full-course scheduling is not available yet, and nothing here predicts exam readiness.</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Saving answers: {status.supabase ? "connected" : "not connected"}</li>
          <li>AI tutor and AI feedback: deferred</li>
          <li>Email notifications: {mailRule(process.env, "NOTIFICATION_EMAILS") === "off" ? "off" : "on, see Settings"}</li>
        </ul>
      </section>
    </PageShell>
  );
}
