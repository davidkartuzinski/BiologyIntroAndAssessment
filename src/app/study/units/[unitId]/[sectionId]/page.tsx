import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentBlocks } from "@/components/content/blocks";
import { glossaryForPage } from "@/lib/glossary/linker";
import { VocabularyList } from "@/components/content/vocabulary-list";
import { WithContents } from "@/components/lessons/section-contents";
import { Ruled } from "@/components/ruled";
import { PageShell } from "@/components/page-shell";
import { assessmentHref, getSection, getTerm, getUnit, sectionHref, unitHref } from "@/lib/content";
import { requireSubject } from "@/lib/subjects/store";

export default async function SectionPage({ params }: PageProps<"/study/units/[unitId]/[sectionId]">) {
  const viewer = await requireSubject("biology");
  const { unitId, sectionId } = await params;
  const unit = getUnit(unitId);
  const found = unit ? getSection(unit, sectionId) : undefined;
  if (!unit || !found) notFound();
  const { section, previous, next } = found;

  const glossary = await glossaryForPage(viewer);
  const termsHere = section.termsBeforeUse
    .map((id) => getTerm(unit, id))
    .filter((term) => term !== undefined)
    .map(glossary.current);
  const linker = glossary.linker;
  const isLast = !next;

  const contents = [
    { id: "overview", text: "Overview" },
    ...(termsHere.length > 0 ? [{ id: "words", text: "Words to understand first" }] : []),
    ...section.contentBlocks.flatMap((block) => (block.type === "heading" ? [{ id: block.id, text: block.text }] : [])),
    ...(section.reflectionPrompts ? [{ id: "pause", text: "Pause and connect" }] : []),
    ...(isLast ? [{ id: "recap", text: "End-of-unit recap" }] : []),
  ];

  return (
    <PageShell eyebrow={`${unit.subtitle}, Section ${section.letter}`} title={section.title} layout="margin">
      <WithContents items={contents}>
        <section id="overview" className="scroll-mt-20 space-y-3">
          <h2 className="font-heading text-3xl font-medium tracking-tight">Overview</h2>
          <p className="font-serif">{linker.render(section.summary)}</p>
        </section>
        {termsHere.length > 0 ? <div id="words" className="scroll-mt-20"><VocabularyList title="Words to understand first" terms={termsHere} headingLevel="h2" /></div> : null}
      </WithContents>
      <ContentBlocks blocks={section.contentBlocks} unit={unit} linker={linker} lesson />
      {section.reflectionPrompts ? (
        <Ruled id="pause" className="scroll-mt-20">
          <h2 className="font-heading text-2xl font-medium">Pause and connect</h2>
          {section.reflectionPrompts.intro ? <p className="font-serif">{section.reflectionPrompts.intro}</p> : null}
          <ul className="list-disc space-y-2 pl-6 font-serif">
            {section.reflectionPrompts.prompts.map((prompt) => <li key={prompt}>{prompt}</li>)}
          </ul>
        </Ruled>
      ) : null}
      {isLast ? (
        <section id="recap" className="scroll-mt-20 space-y-3">
          <h2 className="font-heading text-3xl font-medium tracking-tight">End-of-unit recap</h2>
          <p className="font-serif">{unit.recap.intro}</p>
          <ul className="list-disc space-y-2 pl-6 font-serif">
            {unit.recap.points.map((point) => <li key={point}>{point}</li>)}
          </ul>
        </section>
      ) : null}
      <nav aria-label="Section navigation" className="flex flex-wrap justify-between gap-4 border-t border-border pt-6">
        {previous ? (
          <Link className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface-elevated px-4 py-2 font-semibold text-primary hover:border-primary/40 hover:bg-primary-soft/60" href={sectionHref(unit.id, previous.id)}>Back to {previous.title}</Link>
        ) : (
          <Link className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface-elevated px-4 py-2 font-semibold text-primary hover:border-primary/40 hover:bg-primary-soft/60" href={unitHref(unit.id)}>Back to the unit</Link>
        )}
        {next ? (
          <Link className="inline-flex min-h-11 items-center rounded-xl border border-primary bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90" href={sectionHref(unit.id, next.id)}>Next: {next.title}</Link>
        ) : (
          <Link className="inline-flex min-h-11 items-center rounded-xl border border-primary bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90" href={assessmentHref(unit.id)}>Next: {unit.assessment.title}</Link>
        )}
      </nav>
    </PageShell>
  );
}
