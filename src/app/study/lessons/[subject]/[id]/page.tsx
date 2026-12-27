import { notFound } from "next/navigation";
import { MarkFeedbackSeen } from "@/components/attempts/mark-seen";
import { LessonView } from "@/components/lessons/lesson-view";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { StoreError } from "@/lib/attempts/store";
import { getViewer } from "@/lib/auth/viewer";
import { getEntries, getPublished } from "@/lib/lessons/published";
import { getGrading } from "@/lib/lessons/sent";
import { LessonStoreError } from "@/lib/lessons/store";
import { subjects } from "@/site/site";

/** A published lesson. Students' work is saved; staff can try the activities without saving. */
export default async function LessonPage({ params }: PageProps<"/study/lessons/[subject]/[id]">) {
  const viewer = await getViewer();
  const { subject, id } = await params;
  const loaded = await (async () => {
    const lesson = await getPublished(subject, id);
    if (!lesson) return null;
    if (viewer.role !== "learner") return { lesson };
    const [entries, grading] = await Promise.all([getEntries(viewer.userId, lesson), getGrading(viewer.userId, lesson)]);
    return { lesson, entries, grading };
  })().catch((error: unknown) => {
    if (error instanceof LessonStoreError || error instanceof StoreError) return error.message;
    throw error;
  });
  if (!loaded) notFound();
  if (typeof loaded === "string") return <PageShell title="Lesson"><Alert tone="error" role="alert">{loaded}</Alert></PageShell>;
  const { lesson, entries, grading } = loaded;
  const unread = Object.values(grading?.sent ?? {}).flatMap(({ feedback }) => (feedback?.isNew ? [feedback.attempt.humanReviews[0].id] : []));
  return (
    <PageShell eyebrow={subjects.find((known) => known.id === subject)?.name} title={lesson.title} intro={lesson.summary} layout="margin">
      <LessonView lesson={lesson} entries={entries} grading={grading} />
      <MarkFeedbackSeen reviewIds={unread} />
    </PageShell>
  );
}
