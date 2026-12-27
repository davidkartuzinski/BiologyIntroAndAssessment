import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentBlocks } from "@/components/content/blocks";
import { glossaryForPage } from "@/lib/glossary/linker";
import { PageShell } from "@/components/page-shell";
import { assessmentHref, getUnit, sectionHref } from "@/lib/content";
import { requireSubject } from "@/lib/subjects/store";

export default async function UnitPage({ params }: PageProps<"/study/units/[unitId]">) {
  const viewer = await requireSubject("biology");
  const { unitId } = await params;
  const unit = getUnit(unitId);
  if (!unit) notFound();
  const { linker } = await glossaryForPage(viewer);

  return (
    <PageShell eyebrow={unit.subtitle} title={unit.title} layout="margin">
      <ContentBlocks blocks={unit.overview} unit={unit} linker={linker} lesson />
      <section className="space-y-3">
        <h2 className="font-heading text-3xl font-medium tracking-tight">What you should understand by the end</h2>
        <p className="text-muted-foreground">You should be able to:</p>
        <ul className="max-w-[66ch] list-disc space-y-2 pl-6 font-serif">
          {unit.learningObjectives.map((objective) => <li key={objective}>{objective}</li>)}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-3xl font-medium tracking-tight">Suggested study sequence</h2>
        <p className="max-w-[66ch]">{unit.studySequence.note}</p>
        <div className="overflow-x-auto border-b border-border">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-foreground text-foreground">
              <tr>
                <th scope="col" className="py-3 pr-4 font-semibold">Session</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Study</th>
              </tr>
            </thead>
            <tbody>
              {unit.studySequence.sessions.map((row) => (
                <tr key={row.session} className="border-t border-border align-top">
                  <th scope="row" className="py-3 pr-4 font-semibold">{row.session}</th>
                  <td className="py-3 pr-4">{row.study}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-[66ch] text-muted-foreground">{unit.studySequence.closing}</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-3xl font-medium tracking-tight">Sections</h2>
        <ol className="divide-y divide-border border-t-2 border-b border-t-foreground border-b-border">
          {unit.sections.map((section) => (
            <li key={section.id} className="py-4">
              <Link href={sectionHref(unit.id, section.id)} className="inline-flex min-h-11 items-center font-heading text-2xl font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
                Section {section.letter}: {section.title}
              </Link>
              <p className="max-w-[66ch] text-muted-foreground">{section.summary}</p>
            </li>
          ))}
          <li className="py-4">
            <Link href={assessmentHref(unit.id)} className="inline-flex min-h-11 items-center font-heading text-2xl font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">{unit.assessment.title}</Link>
            <p className="max-w-[66ch] text-muted-foreground">Complete this after studying all five sections.</p>
          </li>
        </ol>
      </section>
    </PageShell>
  );
}
