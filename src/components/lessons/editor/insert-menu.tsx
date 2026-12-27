"use client";

import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core/extensions";
import { SuggestionMenuController } from "@blocknote/react";
import { BookOpen, Heading, ImageIcon, Info, List, ListOrdered, Pilcrow, Play, Quote, Puzzle, FileQuestion, FlaskConical, Newspaper, SquareSplitVertical, Table, WholeWord, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { TEACHING_PATTERNS, type PatternSlug } from "@/content/teaching-patterns/schema.ts";
import type { LessonEditor } from "@/lib/lessons/editor-schema";
import { emptyBlock } from "@/lib/lessons/form-schema";
import { newQuestion } from "@/lib/lessons/teacher-parts";

type Props = { editor: LessonEditor; lessonId: string; openNew: (id: string) => void };
type Item = { title: string; subtext: string; icon: LucideIcon; group: string; aliases?: string[]; button?: boolean; insert: { type: "section" | "overview" | "heading" | "paragraph" | "quote" | "note" | "listIntro" | "bulletListItem" | "numberedListItem" } | { card: string; pattern?: PatternSlug } };

const ITEMS: Item[] = [
  { title: "Section", subtext: "A main part of the lesson, with an overview", icon: SquareSplitVertical, group: "Text", aliases: ["title", "chapter", "h1"], button: true, insert: { type: "section" } },
  { title: "Overview", subtext: "What the section covers and how it fits the subject", icon: BookOpen, group: "Text", aliases: ["intro", "summary"], button: true, insert: { type: "overview" } },
  { title: "Heading", subtext: "A smaller title inside a section", icon: Heading, group: "Text", aliases: ["subtitle", "h2"], button: true, insert: { type: "heading" } },
  { title: "Text", subtext: "An ordinary paragraph", icon: Pilcrow, group: "Text", aliases: ["paragraph"], insert: { type: "paragraph" } },
  { title: "List", subtext: "Points in any order", icon: List, group: "Text", aliases: ["bullet"], button: true, insert: { type: "bulletListItem" } },
  { title: "Numbered list", subtext: "Steps in order", icon: ListOrdered, group: "Text", aliases: ["steps"], insert: { type: "numberedListItem" } },
  { title: "List introduction", subtext: "The sentence above a list", icon: Pilcrow, group: "Text", insert: { type: "listIntro" } },
  { title: "Quote", subtext: "Someone else’s words", icon: Quote, group: "Text", insert: { type: "quote" } },
  { title: "Note", subtext: "Something to notice, in a box", icon: Info, group: "Text", aliases: ["callout", "warning"], button: true, insert: { type: "note" } },
  { title: "Picture", subtext: "Your own, or a link", icon: ImageIcon, group: "Pictures, video and tables", aliases: ["image", "photo"], button: true, insert: { card: "image" } },
  { title: "YouTube video", subtext: "Paste its link and say what to look for", icon: Play, group: "Pictures, video and tables", aliases: ["film", "embed"], button: true, insert: { card: "video" } },
  { title: "Table", subtext: "Rows and columns", icon: Table, group: "Pictures, video and tables", insert: { card: "table" } },
  { title: "Article to read", subtext: "A web page, and what to find in it", icon: Newspaper, group: "Pictures, video and tables", aliases: ["link"], insert: { card: "article" } },
  { title: "Question", subtext: "A teacher grades the answer", icon: FileQuestion, group: "Questions and exercises", aliases: ["graded", "test"], insert: { card: "question" } },
  { title: "Real-world exercise", subtext: "Something to do with household materials", icon: FlaskConical, group: "Questions and exercises", aliases: ["experiment", "practical"], insert: { card: "real-world-exercise" } },
];

/** The ones done with a real person come first (owner, 2026-12-27). */
const WITH_PEOPLE: PatternSlug[] = ["talking-heads", "explain-it-to-someone", "perform-and-report"];
const PATTERNS = [...WITH_PEOPLE, ...(Object.keys(TEACHING_PATTERNS) as PatternSlug[]).filter((slug) => !WITH_PEOPLE.includes(slug))];
const patternItem = (slug: PatternSlug): Item => ({ title: TEACHING_PATTERNS[slug].name, subtext: TEACHING_PATTERNS[slug].useWhen, icon: slug === "learn-the-words-first" ? WholeWord : Puzzle, group: "Teaching Patterns", aliases: ["pattern"], insert: { card: "teaching-pattern", pattern: slug } });
const ALL_ITEMS = [...ITEMS, ...PATTERNS.map(patternItem)];

/** Puts the part where the cursor is. Beside a section title it goes below the overview, which always comes first in a section. */
function place(editor: LessonEditor, part: Parameters<LessonEditor["insertBlocks"]>[0][number]) {
  let { block, nextBlock } = editor.getTextCursorPosition();
  if (block.type !== "section" && block.type !== "overview") return insertOrUpdateBlockForSlashMenu(editor, part);
  while (nextBlock?.type === "overview") {
    block = nextBlock;
    nextBlock = editor.getNextBlock(block.id);
  }
  return editor.insertBlocks([part], block.id, "after")[0];
}

/** Adds the item where the cursor is. A card needs filling in, so its form opens straight away. */
function insertItem({ editor, lessonId, openNew }: Props, { insert }: Item) {
  if ("card" in insert) {
    const data = { ...emptyBlock(insert.card, insert.pattern), ...(insert.card === "question" ? { question: newQuestion(lessonId) } : {}) };
    const block = place(editor, { type: "card", props: { data: JSON.stringify(data) } });
    openNew(block.id);
    return;
  }
  const block = place(editor, { type: insert.type });
  if (insert.type === "section") editor.insertBlocks([{ type: "overview" }], block.id, "after");
  editor.setTextCursorPosition(block.id, "end");
  editor.focus();
}

/** Every Teaching Pattern with a line on when to use it. */
function PatternPicker({ onPick, onClose }: { onPick: (item: Item) => void; onClose: () => void }) {
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b border-border pr-16">
          <SheetTitle className="text-2xl">Add a Teaching Pattern</SheetTitle>
          <SheetDescription>It goes where you were writing. You can drag it somewhere else afterwards.</SheetDescription>
        </SheetHeader>
        <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto px-4 pb-6">
          {PATTERNS.map((slug) => (
            <li key={slug}>
              <button type="button" className="w-full space-y-1 py-3 text-left hover:bg-accent" onClick={() => onPick(patternItem(slug))}>
                <span className="flex flex-wrap items-center gap-2 font-semibold">{TEACHING_PATTERNS[slug].name}{WITH_PEOPLE.includes(slug) ? <Badge variant="info">With a real person</Badge> : null}</span>
                <span className="block text-sm">{TEACHING_PATTERNS[slug].summary}</span>
                <span className="block text-sm text-muted-foreground">Use it when: {TEACHING_PATTERNS[slug].useWhen}</span>
              </button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

export function InsertButtons(props: Props) {
  const [picking, setPicking] = useState(false);
  const learn = patternItem("learn-the-words-first");
  // Keeping the focus in the text means the new part lands where the writer was.
  const button = (item: Pick<Item, "title" | "subtext" | "icon">, onClick: () => void) => (
    <Button key={item.title} variant="ghost" size="xs" className="shrink-0" title={item.subtext} onMouseDown={(event) => event.preventDefault()} onClick={onClick}>
      <item.icon aria-hidden />{item.title}
    </Button>
  );
  return (
    <div role="toolbar" aria-label="Add to the lesson" className="flex gap-1 overflow-x-auto sm:flex-wrap">
      {[...ITEMS.filter((item) => item.button), learn].map((item) => button(item, () => insertItem(props, item)))}
      {button({ title: "Teaching Pattern", subtext: "Choose from all of them", icon: Puzzle }, () => setPicking(true))}
      {picking ? <PatternPicker onClose={() => setPicking(false)} onPick={(item) => { setPicking(false); insertItem(props, item); }} /> : null}
    </div>
  );
}

export function SlashMenu(props: Props) {
  return (
    <SuggestionMenuController
      triggerCharacter="/"
      getItems={async (query) =>
        filterSuggestionItems(ALL_ITEMS.map((item) => ({ title: item.title, subtext: item.subtext, aliases: item.aliases, group: item.group, icon: <item.icon size={18} aria-hidden />, onItemClick: () => insertItem(props, item) })), query)}
    />
  );
}
