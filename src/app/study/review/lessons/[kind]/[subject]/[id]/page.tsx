import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonPlanView, LessonView } from "@/components/lessons/lesson-view";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { requireAdministrator } from "@/lib/auth/viewer";
import { getDraft, LessonStoreError } from "@/lib/lessons/store";

export default async function LessonDraftPage({ params }: PageProps<"/study/review/lessons/[kind]/[subject]/[id]">) {
  await requireAdministrator();
  const { kind, subject, id } = await params;
  if (kind !== "lesson" && kind !== "lesson-plan") notFound();
  const draft = await getDraft(kind, subject, id).catch((error) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  if (!draft) notFound();
  const back = <Link href="/study/review/lessons" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Lesson drafts</Link>;
  if (typeof draft === "string") return <PageShell title="Draft">{back}<Alert tone="warning">{draft}</Alert></PageShell>;
  return (
    <PageShell eyebrow={`Draft, ${draft.subject}, version ${draft.version}`} title={draft.title} intro={draft.format === "lesson/v1" ? draft.summary : undefined} layout={draft.format === "lesson/v1" ? "margin" : "column"}>
      {back}
      {draft.format === "lesson/v1" ? <LessonView lesson={draft} /> : <LessonPlanView plan={draft} />}
    </PageShell>
  );
}
