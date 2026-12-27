import { Ruled } from "@/components/ruled";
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
    <Ruled className="space-y-2 pb-0" aria-label={title}>
      <Heading className="font-heading text-2xl font-medium text-foreground">{title}</Heading>
      <dl className="divide-y divide-border">
        {terms.map((term) => (
          <div key={term.id} id={`define-${term.id}`} className="grid gap-1.5 py-3.5 sm:grid-cols-[13rem_1fr] sm:gap-5">
            <dt className="font-semibold text-foreground">{term.term}</dt>
            <dd className="font-serif leading-relaxed text-foreground">{term.definition}</dd>
          </div>
        ))}
      </dl>
    </Ruled>
  );
}
