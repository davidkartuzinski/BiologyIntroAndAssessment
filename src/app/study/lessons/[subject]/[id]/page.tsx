import { notFound } from "next/navigation";
import { LessonView } from "@/components/lessons/lesson-view";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { getViewer } from "@/lib/auth/viewer";
import { getEntries, getPublished } from "@/lib/lessons/published";
import { LessonStoreError } from "@/lib/lessons/store";
import { subjects } from "@/site/site";

/** A published lesson. Students' work is saved; staff can try the activities without saving. */
export default async function LessonPage({ params }: PageProps<"/study/lessons/[subject]/[id]">) {
  const viewer = await getViewer();
  const { subject, id } = await params;
  const loaded = await (async () => {
    const lesson = await getPublished(subject, id);
    return lesson ? { lesson, entries: viewer.role === "learner" ? await getEntries(viewer.userId, lesson) : undefined } : null;
  })().catch((error: unknown) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  if (!loaded) notFound();
  if (typeof loaded === "string") return <PageShell title="Lesson"><Alert tone="error" role="alert">{loaded}</Alert></PageShell>;
  const { lesson, entries } = loaded;
  return (
    <PageShell eyebrow={subjects.find((known) => known.id === subject)?.name} title={lesson.title} intro={lesson.summary} layout="margin">
      <LessonView lesson={lesson} entries={entries} />
    </PageShell>
  );
}
