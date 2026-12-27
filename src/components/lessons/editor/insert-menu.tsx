"use client";

import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core/extensions";
import { SuggestionMenuController } from "@blocknote/react";
import { BookOpen, Heading, ImageIcon, Info, List, ListOrdered, Pilcrow, Play, Quote, SquareSplitVertical, Table, WholeWord, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PatternSlug } from "@/content/teaching-patterns/schema.ts";
import type { LessonEditor } from "@/lib/lessons/editor-schema";
import { emptyBlock } from "@/lib/lessons/form-schema";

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
  { title: "Learn the words first", subtext: "The key words, before the student meets them", icon: WholeWord, group: "Teaching Patterns", aliases: ["vocabulary", "dictionary"], button: true, insert: { card: "teaching-pattern", pattern: "learn-the-words-first" } },
];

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
function insertItem(editor: LessonEditor, { insert }: Item, openNew: (id: string) => void) {
  if ("card" in insert) {
    const block = place(editor, { type: "card", props: { data: JSON.stringify(emptyBlock(insert.card, insert.pattern)) } });
    openNew(block.id);
    return;
  }
  const block = place(editor, { type: insert.type });
  if (insert.type === "section") editor.insertBlocks([{ type: "overview" }], block.id, "after");
  editor.setTextCursorPosition(block.id, "end");
  editor.focus();
}

type Props = { editor: LessonEditor; openNew: (id: string) => void };

export function InsertButtons({ editor, openNew }: Props) {
  return (
    <div role="toolbar" aria-label="Add to the lesson" className="flex gap-1 overflow-x-auto sm:flex-wrap">
      {ITEMS.filter((item) => item.button).map((item) => (
        // Keeping the focus in the text means the new part lands where the writer was.
        <Button key={item.title} variant="ghost" size="xs" className="shrink-0" title={item.subtext} onMouseDown={(event) => event.preventDefault()} onClick={() => insertItem(editor, item, openNew)}>
          <item.icon aria-hidden />{item.title}
        </Button>
      ))}
    </div>
  );
}

export function SlashMenu({ editor, openNew }: Props) {
  return (
    <SuggestionMenuController
      triggerCharacter="/"
      getItems={async (query) =>
        filterSuggestionItems(ITEMS.map((item) => ({ title: item.title, subtext: item.subtext, aliases: item.aliases, group: item.group, icon: <item.icon size={18} aria-hidden />, onItemClick: () => insertItem(editor, item, openNew) })), query)}
    />
  );
}
