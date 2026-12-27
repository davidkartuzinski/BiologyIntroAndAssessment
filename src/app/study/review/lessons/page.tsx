import Link from "next/link";
import { ApiKeys } from "@/components/lessons/api-keys";
import { GuideDownloads, LessonSteps } from "@/components/lessons/guide-downloads";
import { NewLessonForm } from "@/components/lessons/editor/working-copy-forms";
import { ImportForm } from "@/components/lessons/import-form";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { requireAdministrator } from "@/lib/auth/viewer";
import { listAllPublished } from "@/lib/lessons/published";
import { LessonStoreError, listApiKeys, listDrafts } from "@/lib/lessons/store";
import { listWorking } from "@/lib/lessons/working-store";
import { subjects } from "@/site/site";

export default async function LessonDraftsPage() {
  await requireAdministrator();
  const loaded = await Promise.all([listDrafts(), listApiKeys()]).catch((error) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  const note = typeof loaded === "string" ? loaded : null;
  const [drafts, keys] = typeof loaded === "string" ? [[], []] : loaded;
  const shown = new Map((await listAllPublished().catch(() => [])).map((lesson) => [`${lesson.subject}/${lesson.id}`, lesson.version]));
  // Script 0018 may not have been run yet. The rest of the page works without it.
  const working = note ? note : await listWorking().catch((error) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  return (
    <PageShell title="Lesson drafts" intro="Write a lesson yourself, or add lessons and lesson plans written by another AI. Students see a lesson only after you open it and publish it.">
      {note ? <Alert tone="warning" role="status">{note} You can still check a file.</Alert> : null}
      <LessonSteps />
      {typeof working === "string" ? (note ? null : <Alert tone="warning" role="status">{working}</Alert>) : (
        <>
          <NewLessonForm subjects={subjects.map(({ id, name }) => ({ id, name }))} />
          {working.length > 0 ? (
            <section className="space-y-4">
              <h2 className="font-heading text-2xl font-semibold text-foreground">Being written</h2>
              <ul className="divide-y divide-border">
                {working.map((lesson) => (
                  <li key={`${lesson.subject}/${lesson.id}`} className="flex flex-wrap items-center gap-3 py-3">
                    <Link href={`/study/review/lessons/edit/${lesson.subject}/${lesson.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{lesson.title}</Link>
                    <span className="text-sm text-muted-foreground">{subjects.find((known) => known.id === lesson.subject)?.name ?? lesson.subject}, {lesson.baseVersion === 0 ? "new" : `changes to version ${lesson.baseVersion}`}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
      <GuideDownloads />
      <ImportForm canSave={!note} />
      <section className="space-y-4">
        <h2 className="font-heading text-2xl font-semibold text-foreground">Saved lessons</h2>
        {drafts.length === 0 ? <p className="text-muted-foreground">No lessons yet.</p> : (
          <ul className="divide-y divide-border">
            {drafts.map((draft) => (
              <li key={`${draft.kind}/${draft.subject}/${draft.id}`} className="flex flex-wrap items-center gap-3 py-3">
                <Badge variant={draft.kind === "lesson" ? "info" : "outline"}>{draft.kind === "lesson" ? "Lesson" : "Lesson plan"}</Badge>
                <Link href={`/study/review/lessons/${draft.kind}/${draft.subject}/${draft.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">{draft.title}</Link>
                <span className="text-sm text-muted-foreground">{draft.subject}, version {draft.version}</span>
                {draft.kind === "lesson" && shown.has(`${draft.subject}/${draft.id}`) ? <Badge variant="success">Students see version {shown.get(`${draft.subject}/${draft.id}`)}</Badge> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      {note ? null : <ApiKeys keys={keys} />}
    </PageShell>
  );
}
