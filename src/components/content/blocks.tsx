import { Fragment, type ReactNode } from "react";
import type { ContentBlock } from "@/content/schema.ts";
import { GlossaryTerm } from "@/components/glossary/glossary-term";
import { buildMatcher, segmentText, type GlossaryEntry, type Matcher } from "@/lib/glossary/logic";
import { Citations } from "@/components/content/citations";
import { PracticalCard } from "@/components/content/practical-card";
import { RichText } from "@/components/content/rich-text";
import { ResourceCard } from "@/components/content/resource-card";
import { TeachingPattern } from "@/components/teaching-patterns";
import { VocabularyList } from "@/components/content/vocabulary-list";
import { Alert } from "@/components/ui/alert";
import { getResource, getTerm, type BlockSource } from "@/lib/content";
import { cn } from "@/lib/utils";

/**
 * Wraps every occurrence of an active glossary word or phrase in an inline
 * definition button. Server-side and display-only: source text is unchanged.
 */
export class GlossaryLinker {
  private readonly matcher: Matcher;
  private readonly byId: Map<string, GlossaryEntry>;

  constructor(entries: GlossaryEntry[]) {
    this.matcher = buildMatcher(entries);
    this.byId = new Map(entries.map((entry) => [entry.id, entry]));
  }

  /** Current (possibly edited) wording for a lesson vocabulary term. */
  current<T extends { id: string; term: string; definition: string }>(term: T): T {
    const entry = this.byId.get(term.id);
    return entry ? { ...term, term: entry.term, definition: entry.definition } : term;
  }

  render(text: string): ReactNode {
    const segments = segmentText(text, this.matcher);
    if (segments.length === 1 && !segments[0].entry) return text;
    return segments.map((segment, index) =>
      segment.entry ? (
        <GlossaryTerm key={index} text={segment.text} term={segment.entry.term} definition={segment.entry.definition} more={segment.entry.otherMeanings.length > 0} />
      ) : (
        <Fragment key={index}>{segment.text}</Fragment>
      ),
    );
  }
}

function Block({ block, unit, linker, lesson, formatted }: { block: ContentBlock; unit: BlockSource; linker?: GlossaryLinker; lesson?: boolean; formatted?: boolean }) {
  const words = (value: string) => (linker ? linker.render(value) : value);
  const text = (value: string) => (formatted ? <RichText text={value} words={words} /> : words(value));
  const title = (value: string) => (formatted ? <RichText text={value} /> : value);

  switch (block.type) {
    case "heading":
      return lesson
        ? <h2 className="pt-6 font-heading text-3xl font-medium tracking-tight text-foreground">{title(block.text)}</h2>
        : <h3 className="pt-4 font-heading text-2xl font-medium tracking-tight text-foreground">{title(block.text)}</h3>;
    case "paragraph":
      return <p className="max-w-[66ch] font-serif leading-relaxed text-foreground">{text(block.text)}</p>;
    case "quote":
      return (
        <blockquote className="max-w-[64ch] border-l-2 border-foreground py-1 pl-5 font-serif italic text-foreground [&_em]:not-italic">
          {text(block.text)}
        </blockquote>
      );
    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <div className="max-w-[66ch] space-y-2.5 font-serif">
          {block.intro ? <p className="leading-relaxed">{text(block.intro)}</p> : null}
          <ListTag className={cn("space-y-2 pl-6 leading-relaxed", block.ordered ? "list-decimal" : "list-disc")}>
            {block.items.map((item) => (
              <li key={item}>{text(item)}</li>
            ))}
          </ListTag>
        </div>
      );
    }
    case "table":
      return (
        <div className="space-y-2.5">
          {block.caption ? <p className="max-w-[66ch] text-base font-medium text-foreground">{text(block.caption)}</p> : null}
          <div className="overflow-x-auto border-b border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b-2 border-foreground text-foreground">
                <tr>
                  {block.headers.map((header, index) => (
                    <th
                      key={header}
                      scope="col"
                      className={cn("py-3 pr-4 font-semibold", block.numericColumns.includes(index) && "text-right")}
                    >
                      {title(header)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row) => (
                  <tr key={row.join("|")} className="border-t border-border align-top">
                    {row.map((cell, index) =>
                      index === 0 ? (
                        <th key={index} scope="row" className="py-3 pr-4 font-semibold text-foreground">
                          {text(cell)}
                        </th>
                      ) : (
                        <td
                          key={index}
                          className={cn("py-3 pr-4", block.numericColumns.includes(index) && "text-right font-mono tabular-nums")}
                        >
                          {text(cell)}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    case "definitions": {
      const terms = block.termIds
        .map((termId) => getTerm(unit, termId))
        .filter((term) => term !== undefined)
        .map((term) => (linker ? linker.current(term) : term));
      return <VocabularyList title={block.title} terms={terms} headingLevel="h4" />;
    }
    case "note":
      return (
        <Alert tone={block.tone === "caution" ? "warning" : "info"}>
          {text(block.text)}
        </Alert>
      );
    case "resource": {
      const resource = getResource(unit, block.resourceId);
      return resource ? (
        <ResourceCard resource={resource} instructions={block.instructions} reviewNote={block.reviewNote} />
      ) : null;
    }
    case "practical": {
      const practical = unit.practicals.find((candidate) => candidate.id === block.practicalId);
      return practical ? <PracticalCard practical={practical} /> : null;
    }
    case "teaching-pattern":
      return <TeachingPattern block={block} />;
  }
}

export function ContentBlocks({
  blocks,
  unit,
  linker,
  lesson,
  formatted,
}: {
  blocks: ContentBlock[];
  unit: BlockSource;
  linker?: GlossaryLinker;
  /** The blocks are the lesson itself, so their headings are the page's main headings. */
  lesson?: boolean;
  /** The text holds bold, italics and links, as in a lesson with "textFormat". */
  formatted?: boolean;
}) {
  return (
    <div className="space-y-5">
      {blocks.map((block) => (
        <div key={block.id} id={block.id} className="scroll-mt-20 space-y-2">
          <Block block={block} unit={unit} linker={linker} lesson={lesson} formatted={formatted} />
          {"citations" in block && block.citations.length > 0 && block.type !== "resource" ? (
            <Citations citations={block.citations} unit={unit} />
          ) : null}
        </div>
      ))}
    </div>
  );
}
