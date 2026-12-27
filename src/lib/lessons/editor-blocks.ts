/**
 * Turns the sections of a lesson into the blocks the editor shows, and back.
 *
 * The lesson/v1 file stays the only saved form. Text becomes editable blocks.
 * Everything else (pictures, videos, questions, Teaching Patterns and any kind
 * added later) is a "card" that holds the lesson block as JSON, so a field the
 * editor does not know about is still saved. Lesson IDs are the editor's block
 * IDs, so students keep their answers when a lesson is edited.
 *
 * Pure: it does not import the editor (tests/lesson-editor.test.ts runs both).
 */
import { escapeText, linkAddress, mapFormatted, parseRichText, plainText, writeRichText, type Run } from "./rich-text.ts";
import type { WorkingBlock, WorkingLesson, WorkingSection } from "./working.ts";

export type EditorBlock = { id?: string; type: string; props?: Record<string, unknown>; content?: unknown; children?: EditorBlock[] };

/** Text written above the first section title still needs a section to live in. */
export const UNTITLED_SECTION = "untitled-section";

/** Fields of a text block that the editor does not show, such as sourceIds. */
function extraOf(fields: Record<string, unknown>): string {
  const kept = Object.entries(fields).filter(([key, value]) => value !== undefined && !(key === "sourceIds" && Array.isArray(value) && value.length === 0));
  return kept.length > 0 ? JSON.stringify(Object.fromEntries(kept)) : "";
}

function parseObject(json: unknown): Record<string, unknown> {
  if (typeof json !== "string" || !json) return {};
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((part: { text?: string; content?: unknown }) => part.text ?? textOf(part.content)).join("");
}

type Inline = { type?: string; text?: string; styles?: { bold?: boolean; italic?: boolean }; href?: string; content?: unknown };

/** People paste "example.org" or an older http address. Anything else that is not a web page is not a link here. */
function editorLink(href: string): string | null {
  const address = href.trim().replace(/^http:\/\//i, "https://");
  return linkAddress(/^[\w-]+(\.[\w-]+)+([/?#:]|$)/.test(address) ? `https://${address}` : address);
}

function runsOf(content: unknown, href?: string): Run[] {
  if (typeof content === "string") return [{ text: content }];
  if (!Array.isArray(content)) return [];
  return content.flatMap((part: Inline): Run[] => {
    if (part.type === "link") return runsOf(part.content, editorLink(part.href ?? "") ?? undefined);
    return [{ text: part.text ?? "", bold: part.styles?.bold, italic: part.styles?.italic, href }];
  });
}

/** Lesson text with its bold, italics and links, as the editor holds it. */
function inlineOf(source: string): unknown {
  const runs = parseRichText(source);
  if (runs.every((run) => !run.bold && !run.italic && !run.href)) return runs.map((run) => run.text).join("");
  return runs.map(({ text, bold, italic, href }) => {
    const words = { type: "text", text, styles: { ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) } };
    return href ? { type: "link", href, content: [words] } : words;
  });
}

export const cardBlock = ({ id, ...data }: WorkingBlock): EditorBlock => ({ id, type: "card", props: { data: JSON.stringify(data) } });
export const cardData = (block: { id: string; props: { data: string } }): WorkingBlock => ({ type: "unknown", ...parseObject(block.props.data), id: block.id });

function toEditorBlocks(block: WorkingBlock, previous?: WorkingBlock): EditorBlock[] {
  const { id, type, text, ...rest } = block;
  const hasText = typeof text === "string" && text.trim() !== "";
  switch (type) {
    case "heading":
    case "paragraph":
    case "quote":
      return hasText ? [{ id, type, props: { extra: extraOf(rest) }, content: inlineOf(text) }] : [cardBlock(block)];
    case "note": {
      const { tone = "info", ...others } = rest;
      return hasText ? [{ id, type, props: { tone, extra: extraOf(others) }, content: inlineOf(text) }] : [cardBlock(block)];
    }
    case "list": {
      const { items, ordered, intro, ...others } = rest;
      if (!Array.isArray(items) || items.length === 0 || items.some((item) => typeof item !== "string" || !item.trim())) return [cardBlock(block)];
      const hasIntro = typeof intro === "string" && intro.trim() !== "";
      const itemType = ordered ? "numberedListItem" : "bulletListItem";
      // Two lists of the same kind in a row must not become one.
      const starts = !hasIntro && previous?.type === "list" && Boolean(previous.ordered) === Boolean(ordered);
      const extra = extraOf({ ...others, ...(hasIntro ? {} : { intro }), ...(starts ? { starts } : {}) });
      return [
        ...(hasIntro ? [{ id, type: "listIntro", props: { extra }, content: inlineOf(intro) }] : []),
        ...items.map((item, index): EditorBlock => (index === 0 && !hasIntro ? { id, type: itemType, props: { extra }, content: inlineOf(item) } : { type: itemType, content: inlineOf(item) })),
      ];
    }
    default:
      return [cardBlock(block)];
  }
}

/** The sections must hold formatted text. lessonToEditor sees to that. */
export function sectionsToEditor(sections: WorkingSection[]): EditorBlock[] {
  return sections.flatMap((section, index) => [
    ...(index === 0 && section.id === UNTITLED_SECTION && !section.title ? [] : [{ id: section.id, type: "section", content: section.title }]),
    ...section.overview.map((text) => ({ type: "overview", content: inlineOf(text) })),
    ...section.blocks.flatMap((block, position) => toEditorBlocks(block, section.blocks[position - 1])),
  ]);
}

const flat = (blocks: EditorBlock[]): EditorBlock[] => blocks.flatMap((block) => [block, ...flat(block.children ?? [])]);

export function editorToSections(blocks: EditorBlock[]): WorkingSection[] {
  const sections: WorkingSection[] = [];
  const current = () => {
    if (sections.length === 0) sections.push({ id: UNTITLED_SECTION, title: "", overview: [], blocks: [] });
    return sections[sections.length - 1];
  };
  /** The list being collected, and the introduction waiting for its first item. */
  let list: { ordered: boolean; block: WorkingBlock & { items: string[] } } | null = null;
  let intro: { id: string; text: string; extra: Record<string, unknown> } | null = null;
  const endIntro = () => {
    // An introduction with no list after it is ordinary text.
    if (intro) current().blocks.push({ sourceIds: [], ...intro.extra, id: intro.id, type: "paragraph", text: intro.text });
    intro = null;
  };

  for (const block of flat(blocks)) {
    const id = block.id ?? "";
    // A section title is also a link in the list of contents, so it is plain.
    const text = block.type === "section" ? textOf(block.content) : writeRichText(runsOf(block.content));
    const extra = parseObject(block.props?.extra);
    const isItem = block.type === "bulletListItem" || block.type === "numberedListItem";
    // Empty lines are how people leave space while writing. They are not part of the lesson.
    if (block.type !== "card" && block.type !== "section" && !text.trim()) continue;
    if (!isItem) {
      list = null;
      endIntro();
    }

    if (block.type === "section") {
      sections.push({ id, title: text, overview: [], blocks: [] });
    } else if (block.type === "overview") {
      current().overview.push(text);
    } else if (block.type === "card") {
      current().blocks.push(cardData({ id, props: { data: String(block.props?.data ?? "") } }));
    } else if (block.type === "listIntro") {
      intro = { id, text, extra };
    } else if (isItem) {
      const ordered = block.type === "numberedListItem";
      const { starts, ...others } = extra;
      if (!list || list.ordered !== ordered || starts) {
        list = { ordered, block: { sourceIds: [], ...(intro?.extra ?? others), id: intro?.id ?? id, type: "list", ordered, ...(intro ? { intro: intro.text } : {}), items: [] } };
        intro = null;
        current().blocks.push(list.block);
      }
      list.block.items.push(text);
    } else if (block.type === "note") {
      current().blocks.push({ sourceIds: [], ...extra, id, type: "note", tone: block.props?.tone, text });
    } else {
      const type = block.type === "heading" || block.type === "quote" ? block.type : "paragraph";
      current().blocks.push({ sourceIds: [], ...extra, id, type, text });
    }
  }
  endIntro();
  return sections;
}

type LessonText = Pick<WorkingLesson, "sections" | "textFormat">;

/** Inside the editor every lesson has formatted text, so a sign in an older lesson is marked as an ordinary one. */
export function lessonToEditor({ sections, textFormat }: LessonText): EditorBlock[] {
  return sectionsToEditor(textFormat ? sections : sections.map((section) => mapFormatted(section, escapeText)));
}

/** An older lesson stays as it was until someone uses bold, italics or a link in it. */
export function editorToLesson(blocks: EditorBlock[], textFormat: LessonText["textFormat"]): LessonText {
  const sections = editorToSections(blocks);
  let formatted = Boolean(textFormat);
  const plain = sections.map((section) =>
    mapFormatted(section, (text) => {
      formatted ||= parseRichText(text).some((run) => run.bold || run.italic || run.href);
      return plainText(text);
    }));
  return formatted ? { sections, textFormat: "markdown" } : { sections: plain };
}
