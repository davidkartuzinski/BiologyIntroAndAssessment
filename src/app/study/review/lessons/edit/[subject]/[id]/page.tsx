import Link from "next/link";
import { notFound } from "next/navigation";
import { EditorLoader } from "@/components/lessons/editor/editor-loader";
import { VersionChoice } from "@/components/lessons/editor/working-copy-forms";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { requireAdministrator } from "@/lib/auth/viewer";
import { meaningsOf } from "@/lib/glossary/logic";
import { loadGlossary } from "@/lib/glossary/store";
import { LessonStoreError } from "@/lib/lessons/store";
import { openLesson } from "@/lib/lessons/working-store";
import { subjects } from "@/site/site";

export default async function LessonEditorPage({ params }: PageProps<"/study/review/lessons/edit/[subject]/[id]">) {
  await requireAdministrator();
  const { subject, id } = await params;
  const open = await openLesson(subject, id).catch((error) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  if (!open) notFound();
  const back = <Link href="/study/review/lessons" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">← Lesson drafts</Link>;
  if (typeof open === "string") return <PageShell title="Write a lesson">{back}<Alert tone="warning">{open}</Alert></PageShell>;

  const { revision, baseVersion, latestVersion } = open;
  const here = `/study/review/lessons/edit/${subject}/${id}`;
  const copy = revision === null ? null : { subject, id, revision };
  const name = subjects.find((known) => known.id === subject)?.name ?? subject;
  if (copy && baseVersion !== latestVersion) return <PageShell eyebrow={name} title={open.lesson.title}>{back}<VersionChoice copy={copy} latestVersion={latestVersion} after={here} /></PageShell>;
  const glossary = (await loadGlossary()).entries
    .filter((entry) => entry.active && entry.subject === subject)
    .map((entry) => ({ term: entry.term, aliases: entry.aliases, ...(entry.origin ? { origin: entry.origin } : {}), meanings: meaningsOf(entry).map(({ definition, examples = [], note, image }) => ({ definition, examples, note, image })) }));
  return (
    <PageShell eyebrow={`${name}, ${latestVersion === 0 ? "not saved as a version yet" : `after version ${latestVersion}`}`} title="Write a lesson" intro="Your writing saves by itself. Students see nothing until you save a version and publish it.">
      {back}
      <EditorLoader open={open} glossary={glossary} />
    </PageShell>
  );
}
