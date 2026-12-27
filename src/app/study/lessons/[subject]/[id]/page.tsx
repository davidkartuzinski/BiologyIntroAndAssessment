import { currentUser } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { MarkFeedbackSeen } from "@/components/attempts/mark-seen";
import { LessonView } from "@/components/lessons/lesson-view";
import { LiveCoachPanel } from "@/components/coaching/live-coach-panel";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { StoreError } from "@/lib/attempts/store";
import { hasLiveCoach } from "@/content/teaching-patterns/schema.ts";
import { getViewer } from "@/lib/auth/viewer";
import { getCoaching } from "@/lib/coaching/store";
import { linkersForLesson } from "@/lib/glossary/linker";
import { getEntries, getPublished } from "@/lib/lessons/published";
import { getGrading } from "@/lib/lessons/sent";
import { LessonStoreError } from "@/lib/lessons/store";
import { subjects } from "@/site/site";

/** A published lesson. Students' work is saved; staff can try the activities without saving. */
export default async function LessonPage({ params }: PageProps<"/study/lessons/[subject]/[id]">) {
  const viewer = await getViewer();
  const { subject, id } = await params;
  const loaded = await (async () => {
    const lesson = await getPublished(viewer, subject, id);
    if (!lesson) return null;
    if (viewer.role !== "learner") return { lesson };
    const [entries, grading, coaching] = await Promise.all([getEntries(viewer.userId, lesson), getGrading(viewer.userId, lesson), getCoaching(viewer.userId, lesson)]);
    // Clerk remembers the account for this request, so this asks it nothing new.
    const firstName = coaching ? ((await currentUser())?.firstName ?? "") : "";
    return { lesson, entries, grading, coaching, firstName };
  })().catch((error: unknown) => {
    if (error instanceof LessonStoreError || error instanceof StoreError) return error.message;
    throw error;
  });
  if (!loaded) notFound();
  if (typeof loaded === "string") return <PageShell title="Lesson"><Alert tone="error" role="alert">{loaded}</Alert></PageShell>;
  const { lesson, entries, grading, coaching, firstName = "" } = loaded;
  const unread = Object.values(grading?.sent ?? {}).flatMap(({ feedback }) => (feedback?.isNew ? [feedback.attempt.humanReviews[0].id] : []));
  const coachPanels = coaching
    ? Object.fromEntries(lesson.sections.flatMap((section) => section.blocks).flatMap((block) => block.type === "teaching-pattern" && hasLiveCoach(block.pattern) ? [[block.id, (
      <LiveCoachPanel
        key={block.id}
        place={{ subject: lesson.subject, lessonId: lesson.id, version: lesson.version, blockId: block.id }}
        shows={block.pattern === "perform-and-report"}
        studentName={firstName}
        coaching={{ open: coaching.open, account: coaching.account, invitation: coaching.blocks[block.id] }}
      />
    )]] : []))
    : undefined;
  return (
    <PageShell eyebrow={subjects.find((known) => known.id === subject)?.name} title={lesson.title} intro={lesson.summary} layout="margin">
      <LessonView lesson={lesson} entries={entries} grading={grading} coachPanels={coachPanels} studentId={viewer.userId} linkers={await linkersForLesson(viewer, lesson)} />
      <MarkFeedbackSeen reviewIds={unread} />
    </PageShell>
  );
}
