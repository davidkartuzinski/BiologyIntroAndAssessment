import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BlockNoteEditor, createBlockSpec } from "@blocknote/core";
import { PATTERN_SLUGS, TEACHING_PATTERNS } from "../src/content/teaching-patterns/schema.ts";
import { editorToLesson, editorToSections, lessonToEditor, UNTITLED_SECTION, type EditorBlock } from "../src/lib/lessons/editor-blocks.ts";
import { cardConfig, lessonEditorSchema } from "../src/lib/lessons/editor-schema.ts";
import { sectionLevel, smallText, tidyMarkdown } from "../src/lib/lessons/editor-paste.ts";
import { emptyBlock, youTubeUrl } from "../src/lib/lessons/form-schema.ts";
import { checkLesson, type LessonFile } from "../src/lib/lessons/format.ts";
import { contentHash } from "../src/lib/lessons/hash.ts";
import { imageSrc, isImageId, uploadedImageUrl } from "../src/lib/lessons/images.ts";
import { canGrade, hasCoach, newQuestion, raiseQuestions, readParts, separateCopies, withParts } from "../src/lib/lessons/teacher-parts.ts";
import { brokenLinks, escapeText, mapFormatted, parseRichText, plainText, writeRichText } from "../src/lib/lessons/rich-text.ts";
import { describeProblems, finishLesson, newLesson, slugFrom, toWorking, workingLessonSchema, type WorkingLesson } from "../src/lib/lessons/working.ts";

/** The lesson editor (2026-12-27): lessons stay lesson/v1, and opening one in the editor loses nothing. */

// The page draws cards with React. Drawing does not change what is saved, so a plain one stands in here.
const schema = lessonEditorSchema(createBlockSpec(cardConfig, { render: () => ({ dom: document.createElement("div") }) })());

const lessonOf = (raw: unknown): LessonFile => {
  const result = checkLesson(raw);
  assert.ok(result.ok, JSON.stringify(!result.ok && result.issues));
  return result.value;
};
const sample = () => lessonOf(JSON.parse(readFileSync("guides/sample-lesson.json", "utf8")));

/** Opens the sections in the real editor and reads them back, as the page does. */
function lessonThroughEditor(lesson: Pick<WorkingLesson, "sections" | "textFormat">) {
  const editor = BlockNoteEditor.create({ schema, initialContent: lessonToEditor(lesson) as never });
  return editorToLesson(editor.document as unknown as EditorBlock[], lesson.textFormat);
}
const throughEditor = (sections: WorkingLesson["sections"]) => lessonThroughEditor({ sections }).sections;

function assertUnchanged(lesson: LessonFile) {
  const working = workingLessonSchema.parse(JSON.parse(JSON.stringify(toWorking(lesson))));
  const back = lessonOf(finishLesson({ ...working, ...lessonThroughEditor(working) }, lesson.version));
  assert.deepEqual(back, lesson);
  assert.equal(contentHash(back), contentHash(lesson));
}

/** Every kind of block, with every optional field in use. */
function fullLesson(textFormat?: "markdown"): LessonFile {
  const credit = { title: "A leaf", author: "A. Person", sourceUrl: "https://example.org/leaf", licence: "CC BY 4.0" };
  const text = { sourceIds: ["book"] };
  const { textFormat: _format, ...base } = sample();
  void _format;
  return lessonOf({
    ...base,
    ...(textFormat ? { textFormat } : {}),
    version: 7,
    sources: [{ id: "book", title: "A book", creator: "Someone", where: "Page 3" }],
    sections: [
      {
        id: "text", title: "Text  with two spaces", overview: ["One.", "Two,\non two lines."],
        blocks: [
          { id: "h", type: "heading", text: "A heading", ...text },
          { id: "p", type: "paragraph", text: "First line\nsecond line, with  spaces ", ...text },
          { id: "p-blank", type: "paragraph", text: " " },
          { id: "l1", type: "list", items: ["a", "b"], ...text },
          { id: "l2", type: "list", items: ["c"] },
          { id: "l3", type: "list", ordered: true, items: ["d", "e"] },
          { id: "l4", type: "list", ordered: true, intro: "Steps:", items: ["f", "g"], ...text },
          { id: "l5", type: "list", ordered: true, items: ["h"] },
          { id: "l6", type: "list", intro: "", items: ["i"] },
          { id: "q", type: "quote", text: "A quote", ...text },
          { id: "n1", type: "note", text: "A note" },
          { id: "n2", type: "note", tone: "caution", text: "Take care", ...text },
          { id: "t", type: "table", caption: "Sizes", headers: ["Thing", "mm"], rows: [["Cell", "0.1"]], numericColumns: [1], ...text },
          { id: "d", type: "definitions", title: "Words", termIds: ["diffusion"] },
        ],
      },
      {
        id: "media", title: "Media", overview: ["Three."],
        blocks: [
          { id: "i", type: "image", image: { url: "https://example.org/a.jpg", alt: "A leaf", credit }, caption: "Look", ...text },
          { id: "a", type: "article", url: "https://example.org", title: "Read", creator: "Someone", purpose: "To know", lookFor: ["This"] },
          { id: "v", type: "video", url: "https://youtu.be/abcdefghijk", title: "Watch", creator: "Someone", lookFor: ["That"] },
        ],
      },
      { id: "patterns", title: "Patterns", overview: ["Four."], blocks: PATTERN_SLUGS.map((pattern) => ({ id: `pattern-${pattern}`, type: "teaching-pattern", pattern, props: TEACHING_PATTERNS[pattern].example })) },
    ],
    private: {
      teacherNotes: "Keep this.",
      marking: [],
      coaching: [{ blockId: "pattern-explain-it-to-someone", simpleExplanation: ["a"], expertExplanation: ["b"], listenFor: ["c"] }],
    },
  });
}

test("editor: the sample lesson opens and saves back with nothing lost, answers and coach guidance included", () => {
  const lesson = sample();
  assert.ok(lesson.private.marking.length > 0 && lesson.private.coaching?.length);
  assertUnchanged(lesson);
});

test("editor: every kind of block and every Teaching Pattern survives the editor", () => {
  assertUnchanged(fullLesson());
  assertUnchanged(fullLesson("markdown"));
});

test("editor: a kind of block it does not know is kept as it is", () => {
  const sections = [{ id: "s", title: "S", overview: ["o"], blocks: [{ id: "x", type: "simulation", settings: { speed: 2 } }, { id: "y", type: "paragraph", text: 5 }] }];
  assert.deepEqual(throughEditor(sections), sections);
});

test("editor: empty lines are left out, and text before the first title is kept", () => {
  const sections = editorToSections([
    { id: "a", type: "paragraph", content: "Before any title" },
    { id: "b", type: "paragraph", content: "" },
    { id: "s", type: "section", content: "Cells" },
    { id: "o", type: "overview", content: "About cells" },
    { id: "i", type: "listIntro", content: "An introduction with no list" },
    { id: "l", type: "bulletListItem", content: "one", children: [{ id: "m", type: "bulletListItem", content: "nested" }] },
    { id: "e", type: "bulletListItem", content: "" },
    { id: "j", type: "listIntro", content: "Left over" },
  ]);
  assert.equal(sections[0].id, UNTITLED_SECTION);
  assert.deepEqual(sections[0].blocks.map((block) => block.text), ["Before any title"]);
  assert.deepEqual(sections[1], {
    id: "s", title: "Cells", overview: ["About cells"],
    blocks: [
      { id: "i", type: "list", ordered: false, sourceIds: [], intro: "An introduction with no list", items: ["one", "nested"] },
      { id: "j", type: "paragraph", sourceIds: [], text: "Left over" },
    ],
  });
  assert.deepEqual(throughEditor(sections), sections);
});

test("editor: an unfinished lesson can be kept, and the full check says what is missing in plain words", () => {
  const lesson = { ...newLesson("biology", "cells", "Cells"), sections: [{ id: "s", title: "", overview: [], blocks: [] }, { id: "t", title: "What a cell is", overview: ["x"], blocks: [{ id: "v", type: "video", url: "", title: "", creator: "", lookFor: [] }] }] };
  assert.ok(workingLessonSchema.safeParse(lesson).success);
  const checked = checkLesson(finishLesson(lesson, 1));
  assert.equal(checked.ok, false);
  const problems = describeProblems(lesson, checked.ok ? [] : checked.issues);
  assert.ok(problems.some((problem) => problem.blockId === "s" && problem.message === "Give this section a title."));
  assert.ok(problems.some((problem) => problem.blockId === "s" && /Add an overview/.test(problem.message)));
  assert.ok(problems.some((problem) => problem.blockId === "v" && problem.where.startsWith("What a cell is, YouTube video")));
  assert.ok(problems.every((problem) => !/sections\[|Invalid input: expected/.test(problem.message + problem.where)), JSON.stringify(problems));
});

test("editor: removing a graded activity leaves its answer out of the new version only", () => {
  const working = toWorking(sample());
  const without = { ...working, sections: working.sections.map((section) => ({ ...section, blocks: section.blocks.filter((block) => block.id !== "tea-exercise" && block.id !== "explain-diffusion") })) };
  const finished = lessonOf(finishLesson(without, 2));
  assert.deepEqual(finished.private.marking.map((entry) => entry.questionId), ["biology-diffusion-q2"]);
  assert.deepEqual(finished.private.coaching, []);
  assert.equal(without.private.marking.length, 2);
});

test("editor: a title gives a safe address", () => {
  assert.equal(slugFrom("Cells & Tissues: día 1"), "cells-tissues-dia-1");
  assert.equal(slugFrom("???"), "lesson");
});

test("editor: pasted headings become sections and smaller headings", () => {
  assert.equal(sectionLevel([]), 1);
  assert.equal(sectionLevel([1, 2, 3, 2]), 2, "one title at the top: the chapters are one level down");
  assert.equal(sectionLevel([2, 3, 2]), 2);
  assert.equal(sectionLevel([1]), 1);
  assert.equal(tidyMarkdown("## One\n\ntext #5\n\n### Part\n\n## Two"), "# One\n\ntext #5\n\n## Part\n\n# Two");
});

test("editor: pasted formulas keep their small numbers", () => {
  assert.equal(smallText("2", "sub"), "₂");
  assert.equal(smallText("2+", "sup"), "²⁺");
  assert.equal(smallText("max", "sub"), "max");
});

test("editor: every usual kind of YouTube link becomes the one the lesson format takes", () => {
  const good = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
  for (const link of [good, "https://youtu.be/dQw4w9WgXcQ?si=abc", "youtube.com/watch?list=x&v=dQw4w9WgXcQ&t=10", "https://m.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]) assert.equal(youTubeUrl(link), good, link);
  for (const link of ["https://vimeo.com/1", "https://example.org/?u=youtu.be/dQw4w9WgXcQ", "https://youtu.be/tooshort"]) assert.equal(youTubeUrl(link), link);
});

test("editor: a new empty card of every kind can be kept in an unfinished lesson", () => {
  const cards = [...["image", "video", "table", "article", "question", "real-world-exercise"].map((type) => emptyBlock(type)), ...PATTERN_SLUGS.map((slug) => emptyBlock("teaching-pattern", slug))];
  const blocks = cards.map((card, index) => ({ ...card, id: `card-${index}` }));
  const lesson = { ...newLesson("biology", "empty-cards", "Empty cards"), sections: [{ id: "one", title: "One", overview: [], blocks }] };
  const kept = workingLessonSchema.parse(JSON.parse(JSON.stringify(lesson)));
  assert.deepEqual(throughEditor(kept.sections), kept.sections);
});

test("pictures: only an uploaded picture is loaded from the reader's own address", () => {
  const id = "0b6f8a2e-1c1d-4b3c-9a55-0123456789ab";
  assert.equal(imageSrc(uploadedImageUrl(id)), `/api/lesson-images/${id}`);
  for (const url of ["https://example.org/a.jpg", `${uploadedImageUrl(id)}/../x`, `https://example.org/api/lesson-images/${id}`]) assert.equal(imageSrc(url), url);
  for (const bad of ["", "../secret", `${id}.jpg`, id.toUpperCase()]) assert.equal(isImageId(bad), false);
});

test("pictures and unfinished lessons: nobody gets in without the right account", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const view = read("src/app/api/lesson-images/[id]/route.ts");
  assert.ok(view.indexOf("parseRole(") > 0 && view.indexOf("parseRole(") < view.indexOf("await readLessonImage("), "the account is checked before the picture is read");
  assert.doesNotMatch(view, /public, |s-maxage|immutable/);
  const upload = read("src/app/api/lesson-images/route.ts");
  assert.ok(upload.indexOf("parseAdministrator(metadata)") > 0 && upload.indexOf("parseAdministrator(metadata)") < upload.indexOf("arrayBuffer()"));
  const actions = read("src/app/study/lesson-editor-actions.ts");
  assert.equal(actions.match(/export async function \w+Action/g)?.length, actions.match(/await administratorId\(\)/g)?.length, "every action checks for an Administrator");
  const sql = read("supabase/migrations/0018_lesson_editor.sql");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.lesson_working_copies from anon, authenticated/);
  assert.match(sql, /'lesson-images', 'lesson-images', false/);
  assert.doesNotMatch(sql, /create policy/i);
});

const HOMO = "The human, *Homo sapiens*, is **not** a [great *ape*](https://example.org/a_(b)?c=1) by accident.";

test("text: italics, bold and links are read, and signs without a partner are only signs", () => {
  assert.deepEqual(parseRichText("a *b* **c** ***d*** [e *f*](https://x.org)"), [
    { text: "a " }, { text: "b", italic: true }, { text: " " }, { text: "c", bold: true }, { text: " " }, { text: "d", bold: true, italic: true }, { text: " " },
    { text: "e ", href: "https://x.org" }, { text: "f", italic: true, href: "https://x.org" },
  ]);
  for (const plain of ["3 * 4 * 5", "a* b", "****", "[1]", "see [a](b", "_no_", "C:\\folder"]) assert.deepEqual(parseRichText(plain), [{ text: plain }], plain);
  assert.equal(plainText("3 \\* 4, \\[1\\]"), "3 * 4, [1]");
});

test("text: only https links are followed", () => {
  for (const link of ["[x](javascript:alert(1))", "[x](http://example.org)", "[x](data:text/html,1)", '[x](https://a.org/"onclick)', "[x](//a.org)"]) {
    assert.ok(parseRichText(link).every((run) => !run.href), link);
    assert.equal(brokenLinks(link).length, 1, link);
  }
  const lesson = { ...sample(), sections: sample().sections.map((section) => ({ ...section, overview: ["[x](http://example.org)"] })) };
  const checked = checkLesson(lesson);
  assert.ok(!checked.ok && checked.issues.some((issue) => issue.path === "sections[0].overview[0]" && /https/.test(issue.message)));
  assert.ok(checkLesson({ ...lesson, textFormat: undefined }).ok, "an older lesson shows it as typed, as before");
});

test("text: whatever is written can be read back the same", () => {
  const parts = ["a", "b", "*", "**", "\\", "[", "]", "(", ")", " ", "\n", "é", "[x](https://e.org/a)"];
  const looks = (source: string) => parseRichText(source).flatMap((run) => [...run.text].filter((letter) => letter.trim()).map((letter) => [letter, Boolean(run.bold), Boolean(run.italic), run.href]));
  let seed = 7;
  for (let round = 0; round < 5000; round += 1) {
    const source = Array.from({ length: 10 }, () => parts[(seed = (seed * 1103515245 + 12345) % 2147483648) % parts.length]).join("");
    const written = writeRichText(parseRichText(source));
    assert.deepEqual(looks(written), looks(source), JSON.stringify(source));
    assert.equal(writeRichText(parseRichText(written)), written);
    assert.equal(plainText(escapeText(source)), source);
  }
});

test("editor: italics, bold and links survive in every kind of text", () => {
  const lesson = fullLesson("markdown");
  const rich = { ...lesson, sections: lesson.sections.map((section) => mapFormatted(section, () => writeRichText(parseRichText(HOMO)))) };
  assertUnchanged(lessonOf(rich));
});

test("editor: an older lesson keeps its stars, and changes format only when someone formats something", () => {
  const sections = [{ id: "s", title: "S", overview: ["2 *x* y"], blocks: [{ id: "p", type: "paragraph", sourceIds: [], text: "a **b** [c](https://d.org) \\*" }, { id: "t", type: "table", headers: ["*h*"], rows: [["*c*"]], numericColumns: [], sourceIds: [] }] }];
  assert.deepEqual(lessonThroughEditor({ sections }), { sections });
  const blocks = lessonToEditor({ sections });
  const formatted = editorToLesson([...blocks, { id: "n", type: "paragraph", content: [{ type: "text", text: "Homo sapiens", styles: { italic: true } }] }], undefined);
  assert.equal(formatted.textFormat, "markdown");
  assert.equal(formatted.sections[0].blocks.at(-1)?.text, "*Homo sapiens*");
  assert.equal(plainText(formatted.sections[0].overview[0]), "2 *x* y", "its old stars are still stars");
});

test("editor: a link typed without https is repaired, and an unsafe one becomes text", () => {
  const link = (href: string) => editorToSections([{ id: "p", type: "paragraph", content: [{ type: "link", href, content: [{ type: "text", text: "x", styles: {} }] }] }])[0].blocks[0].text;
  assert.equal(link("example.org/a"), "[x](https://example.org/a)");
  assert.equal(link("http://example.org"), "[x](https://example.org)");
  for (const bad of ["javascript:alert(1)", "mailto:a@example.org", ""]) assert.equal(link(bad), "x");
});

test("answers: the grader's answer and the coach's guidance are kept beside their activity, in the private part", () => {
  const block = { id: "e", type: "teaching-pattern", pattern: "explain-it-to-someone", question: { id: "q", version: 2 } };
  assert.ok(canGrade(block) && hasCoach(block));
  assert.ok(!canGrade({ type: "teaching-pattern", pattern: "talking-heads" }) && canGrade({ type: "question" }) && !canGrade({ type: "table" }));
  const empty = { marking: [], teacherNotes: "Keep" };
  const parts = { marking: { modelAnswer: "Because.", keyPoints: ["x"] }, coaching: { listenFor: ["y"] } };
  const kept = withParts(empty, block, parts);
  assert.deepEqual(kept, { teacherNotes: "Keep", marking: [{ modelAnswer: "Because.", keyPoints: ["x"], questionId: "q", questionVersion: 2 }], coaching: [{ listenFor: ["y"], blockId: "e" }] });
  assert.equal(readParts(kept, block).marking.modelAnswer, "Because.");
  assert.deepEqual(withParts(empty, block, { marking: { modelAnswer: "", keyPoints: [""] }, coaching: {} }), empty, "nothing written, nothing kept");
  assert.match(newQuestion("a".repeat(80)).id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(newQuestion("a".repeat(80)).id.length <= 80);
});

test("answers: a changed graded question gets the next version, with its answer", () => {
  const before = toWorking(sample());
  const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
  assert.equal(raiseQuestions(before, before, same), before);
  const change = (id: string) => ({ ...before, sections: before.sections.map((section) => ({ ...section, blocks: section.blocks.map((block) => (block.id === id ? { ...block, prompt: "Another question?" } : block)) })) });
  const after = raiseQuestions(change("temperature-question"), before, same);
  assert.deepEqual(after.private.marking.map((entry) => entry.questionVersion), [1, 2]);
  assert.ok(checkLesson(finishLesson(after, 2)).ok);
});

test("answers: a missing part of an answer is shown at its activity", () => {
  const working = toWorking(sample());
  const lesson = finishLesson({ ...working, private: { ...working.private, marking: working.private.marking.map((entry) => ({ ...entry, modelAnswer: "" })) } }, 2) as WorkingLesson;
  const checked = checkLesson(lesson);
  const problems = describeProblems(lesson, checked.ok ? [] : checked.issues);
  assert.deepEqual(problems.map((problem) => problem.blockId), ["tea-exercise", "temperature-question"]);
  assert.match(problems[1].where, /Question, Full answer$/);
});

test("answers: a copied graded question gets its own question and answer", () => {
  const working = toWorking(sample());
  assert.equal(separateCopies(working), working);
  const question = working.sections.flatMap((section) => section.blocks).find((block) => block.id === "temperature-question")!;
  const copied = separateCopies({ ...working, sections: [...working.sections, { id: "more", title: "More", overview: ["x"], blocks: [{ ...question, id: "copy" }] }] });
  const copy = copied.sections.at(-1)!.blocks[0].question as { id: string };
  assert.notEqual(copy.id, (question.question as { id: string }).id);
  assert.equal(copied.private.marking.length, working.private.marking.length + 1);
  assert.ok(checkLesson(finishLesson(copied, 2)).ok);
});
