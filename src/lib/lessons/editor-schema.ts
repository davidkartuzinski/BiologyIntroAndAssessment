/**
 * The kinds of block the lesson editor knows, built on BlockNote.
 * Lesson text can be bold or italic and can hold links (rich-text.ts), so there are no other styles here.
 * The card is drawn by React, so the component passes in its own drawing.
 */
import { BlockNoteSchema, createBlockSpec, createExtension, defaultBlockSpecs, defaultStyleSpecs, type BlockSpec, type PropSchema } from "@blocknote/core";
import { escapeText } from "./rich-text.ts";

const extra = { extra: { default: "" } } as const;

/** One of BlockNote's own blocks, without colours and alignment, and with room for the fields it does not show. */
const plain = <T extends string, P extends PropSchema>(spec: BlockSpec<T, PropSchema, "inline">, propSchema: P) =>
  ({ ...spec, config: { ...spec.config, propSchema } }) as unknown as BlockSpec<T, P, "inline">;

function textElement(tag: string, className: string) {
  const dom = document.createElement(tag);
  dom.className = `bn-inline-content ${className}`;
  return { dom, contentDOM: dom };
}

/** Typing "# " or "## " at the start of a line turns it into this kind of block. */
const shortcut = (key: string, find: RegExp, type: string) => createExtension({ key, inputRules: [{ find, replace: () => ({ type, props: {} }) }] });

const section = createBlockSpec(
  { type: "section", propSchema: {}, content: "inline" },
  { parse: (element) => (element.tagName === "H1" ? {} : undefined), render: () => textElement("h2", "lesson-section"), meta: { isolating: false } },
  [shortcut("lesson-section-shortcut", /^#\s$/, "section")],
);
const heading = createBlockSpec(
  { type: "heading", propSchema: extra, content: "inline" },
  { parse: (element) => (/^H[2-6]$/.test(element.tagName) ? {} : undefined), render: () => textElement("h3", "lesson-heading"), meta: { isolating: false } },
  [shortcut("lesson-heading-shortcut", /^#{2,6}\s$/, "heading")],
);
const overview = createBlockSpec({ type: "overview", propSchema: {}, content: "inline" }, { render: () => textElement("p", "lesson-overview"), meta: { isolating: false } });
const listIntro = createBlockSpec({ type: "listIntro", propSchema: extra, content: "inline" }, { render: () => textElement("p", "lesson-list-intro"), meta: { isolating: false } });
const note = createBlockSpec(
  { type: "note", propSchema: { tone: { default: "info", values: ["info", "caution"] }, ...extra }, content: "inline" },
  { render: (block) => textElement("p", block.props.tone === "caution" ? "lesson-note lesson-caution" : "lesson-note"), meta: { isolating: false } },
);

export const cardConfig = { type: "card", propSchema: { data: { default: "{}" } }, content: "none" } as const;

/** A table copied from a document. Its first row becomes the headers. */
export function tableData(element: HTMLElement): string | null {
  const rows = [...element.querySelectorAll("tr")].map((row) => [...row.querySelectorAll("th, td")].map((cell) => escapeText((cell.textContent ?? "").replace(/\s+/g, " ").trim())));
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0) return null;
  const [headers, ...body] = rows.map((row) => [...row, ...Array<string>(width - row.length).fill("")]);
  return JSON.stringify({ type: "table", headers, rows: body, numericColumns: [], sourceIds: [] });
}

export const parseCard = (element: HTMLElement) => {
  const data = element.tagName === "TABLE" ? tableData(element) : null;
  return data ? { data } : undefined;
};

export type CardSpec = BlockSpec<"card", typeof cardConfig.propSchema, "none">;

export function lessonEditorSchema(card: CardSpec) {
  const { paragraph, quote, bulletListItem, numberedListItem } = defaultBlockSpecs;
  return BlockNoteSchema.create({
    blockSpecs: {
      paragraph: plain(paragraph as never, extra) as BlockSpec<"paragraph", typeof extra, "inline">,
      section: section(),
      heading: heading(),
      overview: overview(),
      quote: plain(quote as never, extra) as BlockSpec<"quote", typeof extra, "inline">,
      listIntro: listIntro(),
      bulletListItem: plain(bulletListItem as never, extra) as BlockSpec<"bulletListItem", typeof extra, "inline">,
      numberedListItem: plain(numberedListItem as never, { ...extra, start: { default: undefined, type: "number" } }) as BlockSpec<"numberedListItem", typeof extra, "inline">,
      note: note(),
      card,
    },
    styleSpecs: { bold: defaultStyleSpecs.bold, italic: defaultStyleSpecs.italic },
  });
}

export type LessonEditorSchema = ReturnType<typeof lessonEditorSchema>;
export type LessonEditor = LessonEditorSchema["BlockNoteEditor"];
