import type { VocabularyTerm } from "@/content/schema.ts";

export function VocabularyList({
  title,
  terms,
  headingLevel = "h3",
}: {
  title: string;
  terms: VocabularyTerm[];
  headingLevel?: "h2" | "h3" | "h4";
}) {
  const Heading = headingLevel;
  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-2xs" aria-label={title}>
      <Heading className="mb-4 font-heading text-xl font-semibold text-foreground">{title}</Heading>
      <dl className="divide-y divide-border">
        {terms.map((term) => (
          <div key={term.id} id={`define-${term.id}`} className="grid gap-1.5 py-3.5 sm:grid-cols-[13rem_1fr] sm:gap-5">
            <dt className="font-semibold text-foreground">{term.term}</dt>
            <dd className="leading-relaxed text-foreground">{term.definition}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
