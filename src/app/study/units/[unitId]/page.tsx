import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentBlocks } from "@/components/content/blocks";
import { glossaryForPage } from "@/lib/glossary/linker";
import { PageShell } from "@/components/page-shell";
import { assessmentHref, getUnit, sectionHref } from "@/lib/content";

export default async function UnitPage({ params }: PageProps<"/study/units/[unitId]">) {
  await auth.protect();
  const { unitId } = await params;
  const unit = getUnit(unitId);
  if (!unit) notFound();
  const { linker } = await glossaryForPage();

  return (
    <PageShell eyebrow={unit.subtitle} title={unit.title}>
      <ContentBlocks blocks={unit.overview} unit={unit} linker={linker} />
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <h2 className="font-heading text-2xl font-semibold">What you should understand by the end</h2>
        <p className="text-muted-foreground">You should be able to:</p>
        <ul className="max-w-[66ch] list-disc space-y-2 pl-6">
          {unit.learningObjectives.map((objective) => <li key={objective}>{objective}</li>)}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-2xl font-semibold">Suggested study sequence</h2>
        <p className="max-w-[66ch]">{unit.studySequence.note}</p>
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/70 text-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Session</th>
                <th scope="col" className="px-4 py-3 font-semibold">Study</th>
              </tr>
            </thead>
            <tbody>
              {unit.studySequence.sessions.map((row) => (
                <tr key={row.session} className="border-t border-border align-top transition-colors hover:bg-muted/30">
                  <th scope="row" className="px-4 py-3 font-semibold">{row.session}</th>
                  <td className="px-4 py-3">{row.study}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="max-w-[66ch] text-muted-foreground">{unit.studySequence.closing}</p>
      </section>
      <section className="space-y-3">
        <h2 className="font-heading text-2xl font-semibold">Sections</h2>
        <ol className="space-y-3">
          {unit.sections.map((section) => (
            <li key={section.id} className="rounded-2xl border border-border bg-card p-5 shadow-2xs transition-colors hover:border-primary/40">
              <Link href={sectionHref(unit.id, section.id)} className="inline-flex min-h-11 items-center font-heading text-xl font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
                Section {section.letter}: {section.title}
              </Link>
              <p className="max-w-[66ch] text-muted-foreground">{section.summary}</p>
            </li>
          ))}
          <li className="rounded-2xl border border-primary/30 bg-primary-soft/50 p-5 shadow-2xs">
            <Link href={assessmentHref(unit.id)} className="inline-flex min-h-11 items-center font-heading text-xl font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">{unit.assessment.title}</Link>
            <p className="max-w-[66ch] text-muted-foreground">Complete this after studying all five sections.</p>
          </li>
        </ol>
      </section>
    </PageShell>
  );
}
