import { PageShell } from "@/components/page-shell";
import { TeachingPattern } from "@/components/teaching-patterns";
import { teachingPatternBlockSchema, PATTERN_SLUGS, TEACHING_PATTERNS } from "@/content/teaching-patterns/schema.ts";
import { requireAdministrator } from "@/lib/auth/viewer";

export default async function TeachingPatternsPage() {
  await requireAdministrator();
  return (
    <PageShell title="Teaching Patterns" intro="Every pattern a lesson can use, working, with example content. The name in grey is what a lesson file calls it.">
      <nav aria-label="Patterns">
        <ul className="columns-1 gap-8 sm:columns-2">
          {PATTERN_SLUGS.map((slug) => (
            <li key={slug}><a href={`#${slug}`} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">{TEACHING_PATTERNS[slug].name}</a></li>
          ))}
        </ul>
      </nav>
      {PATTERN_SLUGS.map((slug) => {
        const pattern = TEACHING_PATTERNS[slug];
        const block = teachingPatternBlockSchema.parse({ id: slug, type: "teaching-pattern", pattern: slug, props: pattern.example });
        return (
          <section key={slug} id={slug} className="scroll-mt-20 space-y-4 border-t border-border pt-8">
            <h2 className="font-heading text-2xl font-semibold text-foreground">{pattern.name} <code className="font-mono text-sm font-normal text-muted-foreground">{slug}</code></h2>
            <p className="max-w-[66ch]">{pattern.summary} <span className="text-muted-foreground">Use it when: {pattern.useWhen}</span></p>
            <TeachingPattern block={block} />
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-primary">Props used in this example</summary>
              <pre className="overflow-x-auto rounded-xl bg-muted p-4 font-mono text-sm">{JSON.stringify(pattern.example, null, 2)}</pre>
            </details>
          </section>
        );
      })}
    </PageShell>
  );
}
