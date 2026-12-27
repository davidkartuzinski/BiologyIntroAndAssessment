import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LESSON_GUIDES, LESSON_STEPS } from "@/lib/lessons/guide-files";

/** Download buttons for the two files that teach another AI to write lessons. */
export function GuideDownloads() {
  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl font-semibold text-foreground">Write a lesson with another AI</h2>
      <p className="max-w-prose text-muted-foreground">Give both files to an AI such as Gemini or Perplexity, and ask for the lesson you want. Then paste its answer below.</p>
      <div className="flex flex-wrap gap-3">
        {LESSON_GUIDES.map((name) => (
          <Button key={name} asChild variant="outline">
            <a href={`/api/review/guides/${name}`}><Download aria-hidden="true" />{name}</a>
          </Button>
        ))}
      </div>
    </section>
  );
}

/** The steps for making a lesson, for someone new or back after a while. */
export function LessonSteps() {
  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl font-semibold text-foreground">How our lessons are made</h2>
      <p className="max-w-prose text-muted-foreground">New here, or back after a while? Start with step 1.</p>
      <ol className="divide-y divide-border">
        {LESSON_STEPS.map(({ file, title, summary }, index) => (
          <li key={file} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="max-w-prose">
              <p className="font-semibold text-foreground">Step {index + 1}: {title}</p>
              <p className="text-muted-foreground">{summary}</p>
            </div>
            <Button asChild variant="outline">
              <a href={`/api/review/guides/${file}`}><Download aria-hidden="true" />{file}</a>
            </Button>
          </li>
        ))}
      </ol>
    </section>
  );
}
