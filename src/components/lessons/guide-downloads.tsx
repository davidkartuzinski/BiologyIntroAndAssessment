import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LESSON_GUIDES } from "@/lib/lessons/guide-files";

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
