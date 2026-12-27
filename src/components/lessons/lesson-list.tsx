import Link from "next/link";
import type { PublishedSummary } from "@/lib/lessons/published";

export function LessonList({ lessons }: { lessons: PublishedSummary[] }) {
  return (
    <ul className="divide-y divide-border">
      {lessons.map((lesson) => (
        <li key={`${lesson.subject}/${lesson.id}`} className="py-3">
          <Link href={`/study/lessons/${lesson.subject}/${lesson.id}`} className="inline-flex min-h-11 items-center font-heading text-xl font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">{lesson.title}</Link>
          <p className="max-w-[66ch] text-muted-foreground">{lesson.summary}</p>
        </li>
      ))}
    </ul>
  );
}
