import { GlossaryManager } from "@/components/glossary/glossary-manager";
import { PageShell } from "@/components/page-shell";
import { Alert } from "@/components/ui/alert";
import { requireAdministrator } from "@/lib/auth/viewer";
import { reviewerNames } from "@/lib/attempts/store";
import { loadGlossary, refreshDefaultWording } from "@/lib/glossary/store";

export default async function ManageGlossaryPage() {
  await requireAdministrator();
  await refreshDefaultWording();
  const { entries, source, note } = await loadGlossary();
  const names = await reviewerNames(entries.flatMap((entry) => (entry.updatedBy ? [entry.updatedBy] : []))).catch(() => new Map<string, string>());
  return (
    <PageShell title="Edit dictionary" intro="Definitions Lauren sees when she taps a dotted-underlined word. Changes appear on her next page load.">
      {source !== "database" ? (
        <Alert tone="warning" role="status">
          {note} Editing is available once the glossary table exists.
        </Alert>
      ) : null}
      <GlossaryManager
        editable={source === "database"}
        entries={entries.map((entry) => ({ ...entry, updatedByName: entry.updatedBy ? (names.get(entry.updatedBy) ?? "a reviewer") : null }))}
      />
    </PageShell>
  );
}
