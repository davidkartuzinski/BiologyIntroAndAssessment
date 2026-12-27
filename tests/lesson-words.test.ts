import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildMatcher, entryFromDefault, segmentText, type GlossaryEntry } from "../src/lib/glossary/logic.ts";
import { addTerm, fillMeanings, lessonWords, planWords, withLessonWords, wordsPlace } from "../src/lib/lessons/words.ts";

/** Words from a lesson go into the dictionary, and have tooltips in lessons (2026-12-27). */

const entry = (term: string, definition: string, more: Partial<GlossaryEntry> = {}): GlossaryEntry => ({ ...entryFromDefault({ id: term.toLowerCase(), term, definition, aliases: [] }), ...more });
const learn = (id: string, terms: { term: string; definition: string }[]) => ({ id, type: "teaching-pattern", pattern: "learn-the-words-first", props: { terms: terms.map((word, index) => ({ id: `${id}-${index}`, ...word })) } });
const lesson = {
  vocabulary: [{ term: "Osmosis", definition: "Water moving through a membrane." }],
  sections: [{ blocks: [{ id: "p", type: "paragraph", text: "x" }, learn("a", [{ term: "osmosis", definition: "Another meaning." }, { term: "Membrane", definition: "A thin layer." }])] }, { blocks: [learn("b", [{ term: "Cell", definition: "From the lesson." }])] }],
};

test("words: every word of a lesson is found once, and the first meaning wins", () => {
  assert.deepEqual(lessonWords(lesson), [{ term: "Osmosis", definition: "Water moving through a membrane." }, { term: "Membrane", definition: "A thin layer." }, { term: "Cell", definition: "From the lesson." }]);
});

test("words: the dictionary keeps its own meanings, also for a word that is switched off or is another form", () => {
  const entries = [entry("Cell", "The dictionary's meaning."), entry("Osmosis", "Off.", { active: false }), entry("Skin", "x", { aliases: ["membrane"] })];
  assert.deepEqual(planWords(lessonWords(lesson), entries), { add: [], refused: [] });
});

test("words: a new word also gets its plural, unless another word has it", () => {
  assert.deepEqual(planWords(lessonWords(lesson), []).add.map((word) => [word.term, word.aliases]), [["Osmosis", []], ["Membrane", ["Membranes"]], ["Cell", ["Cells"]]]);
  assert.deepEqual(planWords([{ term: "Cell", definition: "x" }], [entry("Cells", "y")]).add.map((word) => word.aliases), [[]]);
  assert.deepEqual(planWords([{ term: "w".repeat(90), definition: "x" }, { term: "Long", definition: "d".repeat(1001) }], []).refused.length, 2);
});

test("words: a lesson shows tooltips for its own words before they are in the dictionary", () => {
  const matcher = buildMatcher(withLessonWords([entry("Cell", "The dictionary's meaning.")], lesson));
  const linked = segmentText("A cell has membranes.", matcher).filter((part) => part.entry).map((part) => [part.text, part.entry?.definition]);
  assert.deepEqual(linked, [["cell", "The dictionary's meaning."], ["membranes", "A thin layer."]]);
});

test("words: choosing a word in the text puts it in that section's list, once", () => {
  const card = (id: string, pattern: string) => ({ id, type: "card", props: { data: JSON.stringify({ type: "teaching-pattern", pattern, props: {} }) } });
  const parts = [
    { id: "s1", type: "section" }, { id: "o1", type: "overview" }, { id: "p1", type: "paragraph" },
    { id: "s2", type: "section" }, { id: "o2", type: "overview" }, { id: "c", type: "card", props: { data: card("c", "sequence-it").props.data } }, card("w", "learn-the-words-first"), { id: "l", type: "bulletListItem", children: [{ id: "n", type: "bulletListItem" }] },
  ];
  assert.deepEqual(wordsPlace(parts, "p1"), { after: "o1" });
  assert.deepEqual(wordsPlace(parts, "n"), { card: "w" });
  assert.deepEqual(wordsPlace([{ id: "p", type: "paragraph" }], "p"), { before: "p" });

  const block = { id: "w", type: "teaching-pattern", props: { terms: [{ id: "x", term: "", definition: "" }] } };
  const once = addTerm(block, "Cell", "t1")!;
  assert.deepEqual(fillMeanings(once.props as never, [{ term: "cell", definition: "A unit." }]).terms, [{ id: "t1", term: "Cell", definition: "A unit." }]);
  assert.equal(addTerm(once, "cell", "t2"), once);
  assert.equal(addTerm({ ...block, props: { terms: Array.from({ length: 12 }, (_, index) => ({ id: `${index}`, term: `w${index}`, definition: "d" })) } }, "One more", "t3"), null);
});

test("words: they go into the dictionary only when an Administrator publishes, after publishing worked", () => {
  const actions = readFileSync("src/app/study/lesson-actions.ts", "utf8");
  assert.match(actions, /const userId = await reviewerId\(\);[\s\S]*wordsNote\(userId, await publishLesson\(/);
  assert.doesNotMatch(readFileSync("src/lib/lessons/api.ts", "utf8"), /addWords/);
});
