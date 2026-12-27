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
import type { WorkingBlock, WorkingSection } from "./working.ts";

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

export const cardBlock = ({ id, ...data }: WorkingBlock): EditorBlock => ({ id, type: "card", props: { data: JSON.stringify(data) } });
export const cardData = (block: { id: string; props: { data: string } }): WorkingBlock => ({ type: "unknown", ...parseObject(block.props.data), id: block.id });

function toEditorBlocks(block: WorkingBlock, previous?: WorkingBlock): EditorBlock[] {
  const { id, type, text, ...rest } = block;
  const plain = typeof text === "string" && text.trim() !== "";
  switch (type) {
    case "heading":
    case "paragraph":
    case "quote":
      return plain ? [{ id, type, props: { extra: extraOf(rest) }, content: text }] : [cardBlock(block)];
    case "note": {
      const { tone = "info", ...others } = rest;
      return plain ? [{ id, type, props: { tone, extra: extraOf(others) }, content: text }] : [cardBlock(block)];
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
        ...(hasIntro ? [{ id, type: "listIntro", props: { extra }, content: intro }] : []),
        ...items.map((item, index): EditorBlock => (index === 0 && !hasIntro ? { id, type: itemType, props: { extra }, content: item } : { type: itemType, content: item })),
      ];
    }
    default:
      return [cardBlock(block)];
  }
}

export function sectionsToEditor(sections: WorkingSection[]): EditorBlock[] {
  return sections.flatMap((section, index) => [
    ...(index === 0 && section.id === UNTITLED_SECTION && !section.title ? [] : [{ id: section.id, type: "section", content: section.title }]),
    ...section.overview.map((text) => ({ type: "overview", content: text })),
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
    const text = textOf(block.content);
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
