import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonPlanView, LessonView } from "@/components/lessons/lesson-view";
import { PublishControl } from "@/components/lessons/publish-control";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireAdministrator } from "@/lib/auth/viewer";
import { linkersForLesson } from "@/lib/glossary/linker";
import { listAllPublished } from "@/lib/lessons/published";
import { getDraft, LessonStoreError } from "@/lib/lessons/store";
import { subjects } from "@/site/site";

export default async function LessonDraftPage({ params }: PageProps<"/study/review/lessons/[kind]/[subject]/[id]">) {
  const viewer = await requireAdministrator();
  const { kind, subject, id } = await params;
  if (kind !== "lesson" && kind !== "lesson-plan") notFound();
  const draft = await getDraft(kind, subject, id).catch((error) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  if (!draft) notFound();
  const back = <Link href="/study/review/lessons" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Lesson drafts</Link>;
  if (typeof draft === "string") return <PageShell title="Draft">{back}<Alert tone="warning">{draft}</Alert></PageShell>;
  if (draft.format === "lesson/v1") {
    const published = await listAllPublished().catch((error) => {
      if (error instanceof LessonStoreError) return error.message;
      throw error;
    });
    const { private: teacher, ...lesson } = draft;
    return (
      <PageShell eyebrow={`${subjects.find((known) => known.id === draft.subject)?.name ?? draft.subject}, version ${draft.version}`} title={draft.title} intro={draft.summary} layout="margin">
        {back}
        <Button asChild variant="outline" className="ml-4"><Link href={`/study/review/lessons/edit/${draft.subject}/${draft.id}`}>Edit this lesson</Link></Button>
        {typeof published === "string"
          ? <Alert tone="warning">{published}</Alert>
          : <PublishControl subject={draft.subject} id={draft.id} version={draft.version} shownVersion={published.find((shown) => shown.subject === draft.subject && shown.id === draft.id)?.version ?? null} />}
        <LessonView lesson={lesson} teacher={teacher} studentId={viewer.userId} linkers={await linkersForLesson(viewer, lesson)} />
      </PageShell>
    );
  }
  return (
    <PageShell eyebrow={`Draft, ${draft.subject}, version ${draft.version}`} title={draft.title}>
      {back}
      <LessonPlanView plan={draft} />
    </PageShell>
  );
}
