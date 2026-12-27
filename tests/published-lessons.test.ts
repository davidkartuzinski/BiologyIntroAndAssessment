import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { blockKind, cleanResponse, isEntryBlock, orderFrom, partsFrom, responseFields, type EntryBlock } from "../src/content/teaching-patterns/responses.ts";
import { PATTERN_SLUGS, TEACHING_PATTERNS, teachingPatternBlockSchema } from "../src/content/teaching-patterns/schema.ts";
import { checkLesson } from "../src/lib/lessons/format.ts";

/** Published lessons and what students write in them (2026-12-27). */

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const example = (slug: keyof typeof TEACHING_PATTERNS) => teachingPatternBlockSchema.parse({ id: "block", type: "teaching-pattern", pattern: slug, props: TEACHING_PATTERNS[slug].example }) as EntryBlock;

test("entries: every pattern has fields to save, with unique names and labels", () => {
  // Sentences for new words are not saved (owner, 2026-12-27).
  for (const slug of PATTERN_SLUGS.filter((name) => name !== "learn-the-words-first")) {
    const fields = responseFields(example(slug));
    assert.ok(fields.length > 0, slug);
    assert.equal(new Set(fields.map((field) => field.key)).size, fields.length, slug);
    assert.ok(fields.every((field) => field.label), slug);
  }
});

test("entries: every fixed field a component writes is one that is saved", () => {
  const known = new Set(PATTERN_SLUGS.flatMap((slug) => responseFields(example(slug)).map((field) => field.key)));
  for (const file of ["reasoning", "ordering", "practise"]) {
    const source = read(`src/components/teaching-patterns/${file}-patterns.tsx`);
    for (const [, key] of source.matchAll(/setAnswer\("([^"]+)"/g)) assert.ok(known.has(key), `${file}: ${key}`);
  }
});

test("entries: only the block's own fields are kept, as text, and never too much", () => {
  const block = example("make-a-problem");
  assert.deepEqual(cleanResponse(block, { problem: "P", solution: "", role: "reviewer", __proto__: { problem: "x" } }), { ok: true, answers: { problem: "P" } });
  assert.deepEqual(cleanResponse(block, { problem: { a: 1 }, solution: 4 }), { ok: true, answers: {} });
  assert.equal(cleanResponse(block, { problem: "x".repeat(10_001) }).ok, false);
  for (const wrong of [null, "text", ["a"]]) assert.equal(cleanResponse(block, wrong).ok, false);
  assert.equal(blockKind(block), "make-a-problem");
});

test("entries: a saved order and saved parts come back as they were", () => {
  assert.deepEqual(orderFrom(undefined, ["b", "a"], []), { kept: ["b", "a"], removed: [] });
  assert.deepEqual(orderFrom("a,b", ["b", "x", "a"], ["x"]), { kept: ["a", "b"], removed: ["x"] });
  assert.deepEqual(orderFrom("a,gone,a", ["b", "a"], []), { kept: ["a", "b"], removed: [] });
  assert.deepEqual(partsFrom("1. First 2. thing\n2. \n3. Last"), ["First 2. thing", "", "Last"]);
});

test("entries: the sample lesson's activities can all be saved", () => {
  const checked = checkLesson(JSON.parse(read("guides/sample-lesson.json")));
  assert.ok(checked.ok);
  const blocks = checked.value.sections.flatMap((section) => section.blocks).filter(isEntryBlock);
  assert.ok(blocks.length > 0);
  for (const block of blocks) assert.ok(responseFields(block).length > 0, block.id);
});

test("published lessons: student pages never read the private part", () => {
  const store = read("src/lib/lessons/published.ts");
  assert.doesNotMatch(store, /select\([^)]*private/);
  assert.match(store, /const \{ private: _none, \.\.\.lesson \} = parsed\.data;/);
  const page = read("src/app/study/lessons/[subject]/[id]/page.tsx");
  assert.doesNotMatch(page, /getDraft|teacher=/);
  const view = read("supabase/migrations/0015_published_lessons.sql").split("create or replace view")[1];
  assert.doesNotMatch(view.split("revoke")[0], /private/);
});

test("published lessons: only an Administrator publishes, and only a student's own work is saved", () => {
  const publish = read("src/app/study/lesson-actions.ts").split("export async function publishLessonAction")[1];
  assert.ok(publish.indexOf("await reviewerId()") < publish.indexOf("await publishLesson("));
  assert.match(read("src/app/study/lesson-entry-actions.ts"), /if \(viewer\.role !== "learner"\) return[\s\S]*saveEntry\(viewer\.userId,/);
});
