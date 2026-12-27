import { PageShell } from "@/components/page-shell";
import { dictionaryFor } from "@/lib/glossary/linker";
import { getViewer } from "@/lib/auth/viewer";

export default async function GlossaryPage() {
  const viewer = await getViewer();
  const entries = await dictionaryFor(viewer);
  const active = entries.filter((entry) => entry.active).sort((a, b) => a.term.localeCompare(b.term));
  return (
    <PageShell title="Dictionary" intro="Every word defined so far, in alphabetical order. In lessons, tap any dotted-underlined word to see its definition.">
      <dl className="divide-y divide-border rounded-2xl border border-border bg-card shadow-2xs">
        {active.map((entry) => (
          <div key={entry.id} id={`term-${entry.id}`} className="scroll-mt-20 space-y-1.5 px-6 py-4 target:bg-primary-soft/70">
            <dt className="font-heading text-xl font-semibold text-foreground">{entry.term}</dt>
            <dd className="max-w-[66ch] leading-relaxed">{entry.definition}</dd>
            {entry.aliases.length ? <dd className="text-sm text-muted-foreground">Also: {entry.aliases.join(", ")}</dd> : null}
          </div>
        ))}
      </dl>
    </PageShell>
  );
}
