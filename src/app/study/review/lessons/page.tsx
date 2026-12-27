import Link from "next/link";
import { ApiKeys } from "@/components/lessons/api-keys";
import { GuideDownloads } from "@/components/lessons/guide-downloads";
import { ImportForm } from "@/components/lessons/import-form";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { requireAdministrator } from "@/lib/auth/viewer";
import { listPublished } from "@/lib/lessons/published";
import { LessonStoreError, listApiKeys, listDrafts } from "@/lib/lessons/store";

export default async function LessonDraftsPage() {
  await requireAdministrator();
  const loaded = await Promise.all([listDrafts(), listApiKeys()]).catch((error) => {
    if (error instanceof LessonStoreError) return error.message;
    throw error;
  });
  const note = typeof loaded === "string" ? loaded : null;
  const [drafts, keys] = typeof loaded === "string" ? [[], []] : loaded;
  const shown = new Map((await listPublished().catch(() => [])).map((lesson) => [`${lesson.subject}/${lesson.id}`, lesson.version]));
  return (
    <PageShell title="Lesson drafts" intro="Add lessons and lesson plans written by you or another AI. Students see a lesson only after you open it and publish it.">
      {note ? <Alert tone="warning" role="status">{note} You can still check a file.</Alert> : null}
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
