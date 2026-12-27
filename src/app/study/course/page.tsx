import Link from "next/link";
import { Citations } from "@/components/content/citations";
import { PageShell } from "@/components/page-shell";
import { Badge } from "@/components/ui/badge";
import { getCourse, unitHref } from "@/lib/content";
import { requireSubject } from "@/lib/subjects/store";

export default async function CourseMapPage() {
  await requireSubject("biology");
  const course = getCourse();
  const unit = course.units[0];

  return (
    <PageShell eyebrow={course.qualification} title="Course map">
      <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <Badge variant="success">Available now</Badge>
        <h2 className="font-heading text-2xl font-semibold">
          <Link href={unitHref(unit.id)} className="inline-flex min-h-11 items-center text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
            {unit.subtitle}: {unit.title}
          </Link>
        </h2>
        <p className="text-muted-foreground">{unit.sections.length} sections and a separate assessment.</p>
      </section>
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-heading text-2xl font-semibold">Syllabus topics</h2>
          <p className="text-muted-foreground">Units for these topics have not been written yet.</p>
        </div>
        <ol className="divide-y divide-border rounded-2xl border border-border bg-card shadow-2xs">
          {course.syllabusTopics.map((topic) => (
            <li key={topic.number} className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5">
              <span>{topic.number}. {topic.title}</span>
              <Badge variant="outline">Not yet available</Badge>
            </li>
          ))}
        </ol>
        <Citations citations={[{ kind: "syllabus", refId: course.syllabusTopicsReferenceId }]} unit={unit} />
      </section>
    </PageShell>
  );
}
