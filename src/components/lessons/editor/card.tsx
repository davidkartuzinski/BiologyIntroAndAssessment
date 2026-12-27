"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { createContext, useContext, useMemo, useState } from "react";
import { RichText } from "@/components/content/rich-text";
import { LessonArticle, LessonQuestion, LessonVideo, RealWorldExercise } from "@/components/lessons/lesson-blocks";
import { TeachingPattern } from "@/components/teaching-patterns";
import { CreditedImage } from "@/components/teaching-patterns/frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cardData } from "@/lib/lessons/editor-blocks";
import { cardConfig, lessonEditorSchema, parseCard, type LessonEditor } from "@/lib/lessons/editor-schema";
import { blockSchema } from "@/lib/lessons/form-schema";
import { lessonBlockSchema, type LessonBlock } from "@/lib/lessons/format";
import { blockName, describeProblems, type WorkingBlock } from "@/lib/lessons/working";

type Word = { id: string; term: string; definition: string };
export type CardTools = { edit: (id: string) => void; words: Word[]; defineWord: (text: string) => void };
export const CardContext = createContext<CardTools>({ edit: () => {}, words: [], defineWord: () => {} });

/** The block as a student sees it. */
function Preview({ block, words }: { block: LessonBlock; words: Word[] }) {
  switch (block.type) {
    case "video":
      return <LessonVideo {...block} />;
    case "article":
      return <LessonArticle {...block} />;
    case "image":
      return <CreditedImage image={block.image} caption={block.caption ? <RichText text={block.caption} /> : undefined} />;
    case "real-world-exercise":
      return <RealWorldExercise {...block} />;
    case "question":
      return <LessonQuestion {...block} />;
    case "teaching-pattern":
      return <TeachingPattern block={block} />;
    case "table":
      return (
        <table className="w-full text-left text-sm">
          {block.caption ? <caption className="pb-2 text-left font-medium"><RichText text={block.caption} /></caption> : null}
          <thead className="border-b-2 border-foreground"><tr>{block.headers.map((header, index) => <th key={index} className="py-2 pr-4"><RichText text={header} /></th>)}</tr></thead>
          <tbody>{block.rows.map((row, index) => <tr key={index} className="border-t border-border">{row.map((cell, column) => <td key={column} className="py-2 pr-4"><RichText text={cell} /></td>)}</tr>)}</tbody>
        </table>
      );
    case "definitions":
      return (
        <div className="space-y-2">
          <p className="font-semibold">{block.title}</p>
          <dl>{words.filter((word) => block.termIds.includes(word.id)).map((word) => <div key={word.id}><dt className="font-semibold">{word.term}</dt><dd>{word.definition}</dd></div>)}</dl>
        </div>
      );
    default:
      return null;
  }
}

function missingParts(block: WorkingBlock): string[] {
  const parsed = lessonBlockSchema.safeParse(block);
  if (parsed.success) return [];
  const issues = parsed.error.issues.map((issue) => ({ path: `sections[0].blocks[0]${issue.path.map((part) => (typeof part === "number" ? `[${part}]` : `.${String(part)}`)).join("")}`, message: issue.message }));
  // "Section, Picture, Alt" without the first two, which the card already shows.
  return describeProblems({ sections: [{ id: "s", title: "s", overview: [], blocks: [block] }] }, issues).map((problem) => `${problem.where.split(", ").slice(2).join(", ") || "This activity"}: ${problem.message}`);
}

const isLong = (block: LessonBlock) => block.type === "teaching-pattern" || block.type === "real-world-exercise" || (block.type === "table" && block.rows.length > 5);

function Card({ id, data, editor }: { id: string; data: string; editor: LessonEditor }) {
  const { edit, words } = useContext(CardContext);
  const [open, setOpen] = useState(false);
  const block = useMemo(() => cardData({ id, props: { data } }), [id, data]);
  const parsed = useMemo(() => lessonBlockSchema.safeParse(block), [block]);
  const name = blockName(block);
  const known = blockSchema(block) !== null;
  const long = parsed.success && isLong(parsed.data);
  const missing = parsed.success || !known ? [] : missingParts(block);
  return (
    <div contentEditable={false} className="w-full border border-border bg-background">
      <div className="flex flex-wrap items-center gap-x-1 border-b border-border bg-surface-subtle py-1 pr-1 pl-4">
        <p className="mr-2 text-sm font-bold text-primary">{name}</p>
        {"question" in block && block.question ? <Badge variant="info">Graded</Badge> : null}
        {missing.length > 0 ? <Badge variant="outline">Not finished</Badge> : null}
        <div className="ml-auto flex">
          <Button variant="ghost" size="icon" aria-label={`Move up: ${name}`} title="Move up" onClick={() => editor.moveBlocksUp(id)}><ArrowUp aria-hidden /></Button>
          <Button variant="ghost" size="icon" aria-label={`Move down: ${name}`} title="Move down" onClick={() => editor.moveBlocksDown(id)}><ArrowDown aria-hidden /></Button>
          <Button variant="ghost" size="icon" aria-label={`Remove: ${name}`} title="Remove (undo with Ctrl+Z)" onClick={() => editor.removeBlocks([id])}><Trash2 aria-hidden /></Button>
          {known ? <Button variant="ghost" size="sm" onClick={() => edit(id)}><Pencil aria-hidden />Edit</Button> : null}
        </div>
      </div>
      <div className="space-y-3 p-4">
        {parsed.success ? (
          <div inert className={long && !open ? "max-h-72 overflow-hidden mask-b-from-60%" : undefined}><Preview block={parsed.data} words={words} /></div>
        ) : !known ? (
          <p className="text-sm">This editor doesn’t know this kind of activity yet. It is kept exactly as it is.</p>
        ) : (
          <div className="text-sm">
            <p>Press Edit to finish it.</p>
            <ul className="list-disc pl-6 text-muted-foreground">{missing.slice(0, 6).map((problem) => <li key={problem}>{problem}</li>)}</ul>
          </div>
        )}
        {long ? <Button variant="link" className="px-0" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show all of it"}</Button> : null}
      </div>
    </div>
  );
}

const card = createReactBlockSpec(cardConfig, {
  parse: parseCard,
  render: ({ block, editor }) => <Card id={block.id} data={block.props.data} editor={editor as unknown as LessonEditor} />,
});

export const editorSchema = lessonEditorSchema(card());
