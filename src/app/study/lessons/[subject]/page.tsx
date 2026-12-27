import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonList } from "@/components/lessons/lesson-list";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { getViewer } from "@/lib/auth/viewer";
import { getCourse, unitHref } from "@/lib/content";
import { listPublished } from "@/lib/lessons/published";
import { requireSubject } from "@/lib/subjects/store";
import { subjects } from "@/site/site";

/** Every published lesson in one subject. */
export default async function SubjectLessonsPage({ params }: PageProps<"/study/lessons/[subject]">) {
  const viewer = await getViewer();
  const { subject: id } = await params;
  const subject = subjects.find((candidate) => candidate.id === id);
  if (!subject) notFound();
  await requireSubject(subject.id, viewer);
  const lessons = await listPublished(viewer).then((all) => all.filter((lesson) => lesson.subject === id)).catch(() => null);
  const unit = getCourse().units[0];
  return (
    <PageShell title={`${subject.name} lessons`}>
      {id === "biology" ? <p>New to Biology? Start with <Link href={unitHref(unit.id)} className="font-semibold text-primary underline underline-offset-4">{unit.title}</Link>.</p> : null}
      {lessons === null ? <Alert tone="error" role="alert">The lessons could not be loaded. Reload the page to try again.</Alert> : lessons.length ? <LessonList lessons={lessons} /> : <p className="text-muted-foreground">No lessons yet.</p>}
    </PageShell>
  );
}
