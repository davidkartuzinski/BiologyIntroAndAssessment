import { PageShell } from "@/components/page-shell";
import { dictionaryFor } from "@/lib/glossary/linker";
import { OPEN_WORDNET } from "@/lib/dictionary/credit";
import { wordAnchor } from "@/lib/glossary/logic";
import { getViewer } from "@/lib/auth/viewer";

export default async function GlossaryPage() {
  const viewer = await getViewer();
  const entries = await dictionaryFor(viewer);
  const active = entries.filter((entry) => entry.active).sort((a, b) => a.term.localeCompare(b.term));
  return (
    <PageShell title="Glossary" intro="Every word defined so far, in alphabetical order. In lessons, tap any dotted-underlined word to see the meaning that applies there.">
      <dl className="divide-y divide-border rounded-2xl border border-border bg-card shadow-2xs">
        {active.map((entry) => (
          <div key={entry.id} id={wordAnchor(entry.term)} className="scroll-mt-20 space-y-1.5 px-6 py-4 target:bg-primary-soft/70">
            <dt className="font-heading text-xl font-semibold text-foreground">{entry.term}</dt>
            <dd className="max-w-[66ch] leading-relaxed">{entry.otherMeanings.length > 0 ? "1. " : ""}{entry.definition}</dd>
            {entry.otherMeanings.map((meaning, index) => <dd key={index} className="max-w-[66ch] leading-relaxed">{index + 2}. {meaning.definition}</dd>)}
            {entry.aliases.length ? <dd className="text-sm text-muted-foreground">Also: {entry.aliases.join(", ")}</dd> : null}
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        Some meanings come from <a href={OPEN_WORDNET.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{OPEN_WORDNET.name}<span className="sr-only"> (opens in a new tab)</span></a>, which builds on Princeton WordNet, sometimes with changes (<a href={OPEN_WORDNET.licenceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{OPEN_WORDNET.licence}<span className="sr-only">, opens in a new tab</span></a>).
      </p>
    </PageShell>
  );
}
