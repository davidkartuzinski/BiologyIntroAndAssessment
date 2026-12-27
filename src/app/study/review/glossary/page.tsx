import { GlossaryManager } from "@/components/glossary/glossary-manager";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { requireAdministrator } from "@/lib/auth/viewer";
import { reviewerNames } from "@/lib/attempts/store";
import { taughtWords } from "@/lib/glossary/lessons";
import { loadGlossary, refreshDefaultWording } from "@/lib/glossary/store";

export default async function ManageGlossaryPage({ searchParams }: PageProps<"/study/review/glossary">) {
  await requireAdministrator();
  const { word } = await searchParams;
  await refreshDefaultWording();
  const [{ entries, source, note, complete }, taught] = await Promise.all([loadGlossary(), taughtWords()]);
  const names = await reviewerNames(entries.flatMap((entry) => (entry.updatedBy ? [entry.updatedBy] : []))).catch(() => new Map<string, string>());
  return (
    <PageShell title="Edit glossary" intro="The words and meanings that students find in the Glossary, and by tapping a dotted-underlined word. A change here shows on the next page they open.">
      {source !== "database" ? (
        <Alert tone="warning" role="status">
          {note} Editing is available once the glossary table exists.
        </Alert>
      ) : complete ? null : (
        <Alert tone="warning" role="status">Example sentences, notes, pictures, word origins, reviewing, and the lessons that teach a word need database script 0022, which has not been run yet. Everything else works.</Alert>
      )}
      <GlossaryManager
        key={typeof word === "string" ? word : ""}
        start={typeof word === "string" ? word : undefined}
        taught={taught}
        filters={complete}
        editable={source === "database"}
        entries={entries.map((entry) => ({ ...entry, updatedByName: entry.updatedBy ? (names.get(entry.updatedBy) ?? "a reviewer") : null }))}
      />
    </PageShell>
  );
}
