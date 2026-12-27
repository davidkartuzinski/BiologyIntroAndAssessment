import assert from "node:assert/strict";
import { test } from "node:test";
import { countSentences, stillToDo } from "../src/content/teaching-patterns/done.ts";
import { cleanResponse, readableResponse, workOnly, type EntryBlock } from "../src/content/teaching-patterns/responses.ts";
import { PATTERN_SLUGS, TEACHING_PATTERNS, teachingPatternBlockSchema, type PatternSlug } from "../src/content/teaching-patterns/schema.ts";

/** "Mark as done" works only after each pattern's minimum (owner, 2026-12-27). */

const block = (pattern: PatternSlug, props: unknown = TEACHING_PATTERNS[pattern].example) => teachingPatternBlockSchema.parse({ id: "b", type: "teaching-pattern", pattern, props });
const TWO = "This is one. This is two.";

/** Just enough for each example in schema.ts. Taking away any one field must be noticed. */
const ENOUGH: Record<Exclude<PatternSlug, "learn-the-words-first">, Record<string, string>> = {
  "repeat-after-me": { "line-1": "Diffusion is the net movement of particles from a higher to a lower concentration.", "line-1-again": "diffusion is the net movement of particles from a higher to a lower concentration." },
  "look-at-it-closely": { colour: "Green", veins: "A net", feel: "Smooth" },
  "talking-heads": { rehearsals: "2", _hidden: "1" },
  "prove-it-right-or-wrong": { for: TWO, against: TWO, verdict: "right", reason: "The evidence" },
  "compare-and-contrast": { "aspect-1-a": "a", "aspect-1-b": "b", "aspect-2-a": "c", "aspect-2-b": "d", alike: "e", different: "f" },
  "sequence-it": { order: "boil-water,ethanol,iodine,observe", _checked: "yes", missing: "Rinse it" },
  "what-is-false": { first: "Cells respire", _opened: "yes", example: "Yeast", "example-2": "A seed" },
  "a-walk-through": { explanation: TWO, _opened: "yes" },
  "explain-it-to-someone": { explanation: `${TWO} This is three.`, "covered-1": "yes", "covered-2": "yes" },
  "perform-and-report": { still: "yes", timed: "not-yet", report: TWO },
  "concept-associations": { frog: "vertebrate", spider: "invertebrate", bat: "vertebrate", _checked: "yes" },
  "make-a-problem": { problem: "How big is it?", solution: "40 / 0.1 = 400" },
  "good-judgement": { "scenario-1-action": "repeat", "scenario-1-outcome": TWO, "scenario-2-action": "one-dish", "scenario-2-outcome": TWO },
  "break-it-into-parts": { parts: "1. a\n2. b\n3. c", reason: "It fits" },
};

test("done: every pattern asks for its minimum, and nothing in it can be skipped", () => {
  for (const [slug, enough] of Object.entries(ENOUGH) as [PatternSlug, Record<string, string>][]) {
    const now = block(slug);
    assert.ok(stillToDo(now, {}).length > 0, slug);
    assert.deepEqual(stillToDo(now, enough), [], slug);
    for (const key of Object.keys(enough)) {
      // The first example also shows that the truth was read.
      const { [key]: _left, ...rest } = enough;
      void _left;
      if (key === "_opened" && slug === "what-is-false") continue;
      assert.ok(stillToDo(now, rest).length > 0, `${slug}: ${key}`);
    }
    // All of it is saved, with the mark itself.
    const answers = { ...enough, _done: "yes" };
    assert.deepEqual(cleanResponse(now as EntryBlock, answers), { ok: true, answers }, slug);
  }
  assert.deepEqual(Object.keys(ENOUGH).length, PATTERN_SLUGS.length - 1);
  assert.deepEqual(stillToDo(block("learn-the-words-first"), {}), []);
});

test("done: self-checking patterns need the right answer, and give nothing away before the check", () => {
  const sequence = block("sequence-it");
  const wrong = { order: "ethanol,boil-water,iodine,observe", missing: "x" };
  assert.deepEqual(stillToDo(sequence, wrong), stillToDo(sequence, { ...wrong, order: "boil-water,ethanol,iodine,observe" }));
  assert.match(stillToDo(sequence, { ...wrong, _checked: "yes" })[0], /Correct the order/);
  assert.match(stillToDo(sequence, { ...wrong, order: "boil-water,ethanol,iodine,observe,benedicts", _checked: "yes" })[0], /Correct the order/);
  assert.match(stillToDo(block("concept-associations"), { frog: "invertebrate", _checked: "yes" })[0], /0 of 3/);
});

test("done: spoken lines count twice, and sentences are counted simply", () => {
  const say = block("repeat-after-me", { mode: "say", lines: [{ text: "One" }, { text: "Two" }] });
  assert.match(stillToDo(say, { "line-1": "2", "line-2": "1" })[0], /1 of 2/);
  assert.deepEqual(stillToDo(say, { "line-1": "2", "line-2": "2" }), []);
  assert.equal(countSentences("It is 0.1 mm wide. Is it a cell? Yes"), 2);
  assert.equal(countSentences("First line\nSecond line"), 2);
  assert.equal(countSentences(undefined), 0);
});

test("done: a grader never sees the progress", () => {
  const walk = block("a-walk-through") as EntryBlock;
  assert.deepEqual(readableResponse(walk, { _opened: "yes", _done: "yes" }), []);
  assert.deepEqual(workOnly({ explanation: "x", _opened: "yes", _done: "yes" }), { explanation: "x" });
});
