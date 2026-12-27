import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cleanResponse, isEntryBlock } from "../src/content/teaching-patterns/responses.ts";
import { teachingPatternBlockSchema } from "../src/content/teaching-patterns/schema.ts";
import { formsOf, lookUp } from "../src/lib/dictionary/open-wordnet.ts";
import { buildMatcher, entryFromDefault, segmentText, type GlossaryEntry } from "../src/lib/glossary/logic.ts";
import { addSentence, parseSentences, removeSentence, sentenceProblem, sentencesLeft } from "../src/lib/lessons/sentences.ts";
import { addTerm, addTooltip, chosenWord, knownWord, lessonMeanings, lessonWords, planWords, sameMeaning, updateWords, withLessonWords, wordsNear, wordsPlace } from "../src/lib/lessons/words.ts";

/** Words from a lesson go into the glossary, and have tooltips in lessons (2026-12-27). */

const entry = (term: string, definition: string, more: Partial<GlossaryEntry> = {}): GlossaryEntry => ({ ...entryFromDefault({ id: term.toLowerCase(), term, definition, aliases: [] }), ...more });
const learn = (id: string, terms: { term: string; definition: string }[]) => ({ id, type: "teaching-pattern", pattern: "learn-the-words-first", props: { terms: terms.map((word, index) => ({ id: `${id}-${index}`, ...word })) } });
const lesson = {
  vocabulary: [{ term: "Osmosis", definition: "Water moving through a membrane." }],
  sections: [{ blocks: [{ id: "p", type: "paragraph", text: "x" }, learn("a", [{ term: "osmosis", definition: "Another meaning." }, { term: "Membrane", definition: "A thin layer." }])] }, { blocks: [learn("b", [{ term: "Cell", definition: "From the lesson." }])] }],
};

test("words: every word of a lesson is found once, and the first meaning wins", () => {
  assert.deepEqual(lessonWords(lesson), [
    { term: "Osmosis", definition: "Water moving through a membrane.", others: [{ definition: "Another meaning." }] },
    { term: "Membrane", definition: "A thin layer.", others: [] },
    { term: "Cell", definition: "From the lesson.", others: [] },
  ]);
});

test("words: a word that is only mentioned first and studied later has the meaning of each place", () => {
  const root = {
    vocabulary: [{ term: "Root", definition: "Tooltip." }],
    sections: [{ blocks: [] }, { blocks: [learn("plant", [{ term: "Root", definition: "Part of a plant." }])] }, { blocks: [] }, { blocks: [learn("tree", [{ term: "root", definition: "The oldest ancestor." }])] }],
  };
  assert.deepEqual([0, 1, 2, 3].map((section) => lessonWords(root, section)[0].definition), ["Tooltip.", "Part of a plant.", "Part of a plant.", "The oldest ancestor."]);
  const shown = withLessonWords([entry("Root", "Glossary.", { aliases: ["roots"] })], root, 2);
  const linked = segmentText("Two roots", buildMatcher(shown)).find((part) => part.entry)?.entry;
  assert.equal(linked?.definition, "Part of a plant.");
  assert.deepEqual(linked?.otherMeanings.map((meaning) => meaning.definition), ["Tooltip.", "The oldest ancestor.", "Glossary."]);
});

test("words: the glossary keeps its own meaning first, and gets the lesson's beside it", () => {
  const entries = [entry("Cell", "The glossary's meaning."), entry("Osmosis", "Off.", { active: false }), entry("Skin", "a thin  layer", { aliases: ["membrane"] })];
  const { add, change, refused } = planWords(lessonWords(lesson), entries, "lesson-a");
  assert.deepEqual([add, refused], [[], []]);
  assert.deepEqual(change, [{ id: "cell", term: "Cell", definition: "The glossary's meaning.", details: {}, origin: null, otherMeanings: [{ definition: "From the lesson.", from: "lesson-a" }] }]);
});

test("words: a new version of a lesson replaces its own meanings and no others", () => {
  const byHand = { definition: "By hand." };
  const words = [{ term: "Cell", definition: "New.", others: [{ definition: "Also new." }] }];
  const second = entry("Cell", "First.", { otherMeanings: [byHand, { definition: "Old.", from: "lesson-a" }, { definition: "B.", from: "lesson-b" }] });
  assert.deepEqual(planWords(words, [second], "lesson-a").change[0], { id: "cell", term: "Cell", definition: "First.", details: {}, origin: null, otherMeanings: [byHand, { definition: "B.", from: "lesson-b" }, { definition: "New.", from: "lesson-a" }, { definition: "Also new.", from: "lesson-a" }] });
  const first = entry("Cell", "Old.", { definitionFrom: "lesson-a", otherMeanings: [byHand] });
  const { change } = planWords(words, [first], "lesson-a");
  assert.deepEqual(change[0], { id: "cell", term: "Cell", definition: "New.", details: {}, origin: null, otherMeanings: [byHand, { definition: "Also new.", from: "lesson-a" }] });
  // Publishing the same version again changes nothing.
  assert.deepEqual(planWords(words, [{ ...first, ...change[0] }], "lesson-a").change, []);
});

test("words: a new word also gets its plural, unless another word has it", () => {
  assert.deepEqual(planWords(lessonWords(lesson), [], "x").add.map((word) => [word.term, word.aliases]), [["Osmosis", []], ["Membrane", ["Membranes"]], ["Cell", ["Cells"]]]);
  const word = { term: "Cell", definition: "x", others: [] };
  assert.deepEqual(planWords([{ ...word, term: "w".repeat(90) }, { ...word, term: "Long", definition: "d".repeat(1001) }, { ...word, term: "Other", others: [{ definition: "d".repeat(1001) }] }], [], "x").refused.length, 3);
});

test("words: a lesson shows tooltips for its own words before they are in the glossary", () => {
  const matcher = buildMatcher(withLessonWords([entry("Cell", "The glossary's meaning.")], lesson));
  const linked = segmentText("A cell has membranes.", matcher).filter((part) => part.entry).map((part) => [part.text, part.entry?.definition]);
  assert.deepEqual(linked, [["cell", "From the lesson."], ["membranes", "A thin layer."]]);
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
  const once = addTerm(block, { id: "t1", term: "Cell", definition: "A unit.", otherMeanings: [{ id: "o", definition: "A room." }], note: "Keep me." })!;
  assert.deepEqual((once.props as { terms: { id: string }[] }).terms.map((term) => term.id), ["t1"]);
  // Defining it again changes the meanings and keeps the rest.
  assert.deepEqual((addTerm(once, { id: "t2", term: "cell", definition: "Better." })!.props as { terms: unknown[] }).terms, [{ id: "t1", term: "cell", definition: "Better.", note: "Keep me." }]);
  assert.equal(addTerm({ ...block, props: { terms: Array.from({ length: 12 }, (_, index) => ({ id: `${index}`, term: `w${index}`, definition: "d" })) } }, { id: "t3", term: "One more", definition: "d" }), null);
});

test("words: a tooltip goes into the lesson's vocabulary, once", () => {
  const word = chosenWord(" Arachnid ", { definition: "An animal with eight legs.", examples: ["A spider is an arachnid."] }, [], () => "a1");
  const vocabulary = addTooltip([], word);
  assert.deepEqual(vocabulary, [{ id: "a1", term: "Arachnid", definition: "An animal with eight legs." }]);
  assert.deepEqual(addTooltip(vocabulary, { id: "a2", term: "arachnid", definition: "Better." }), [{ id: "a1", term: "Arachnid", definition: "Better." }]);
});

test("words: only ticked meanings go into the lesson, and never the one that applies twice", () => {
  let next = 0;
  const pick = (definition: string) => ({ definition, examples: [] });
  const word = chosenWord("Root", pick("Part of a plant."), [pick("part of a plant"), pick("Where something begins.")], () => `n${next++}`);
  assert.deepEqual(word.otherMeanings?.map((meaning) => meaning.definition), ["Where something begins."]);
  const root = { term: "Root", aliases: ["roots"], origin: "Old English.", meanings: [pick("a"), pick("b")] };
  assert.equal(knownWord("ROOTS", [root]), root);
  // A meaning from the glossary brings what belongs to it.
  const whole = chosenWord("Root", { ...pick("a"), examples: ["A root."], note: "Plural: roots.", origin: "Old English." }, [], () => "n");
  assert.deepEqual(whole, { id: "n", term: "Root", definition: "a", examples: ["A root."], note: "Plural: roots.", origin: "Old English." });
});

test("words: a word that a saved lesson defines starts with the lesson's own meaning, from the same section first", () => {
  const block = (id: string, definition: string) => learn(id, [{ term: "Osmosis", definition }]);
  const saved = { vocabulary: [{ term: "Cell", definition: "From a tooltip." }], sections: [{ blocks: [block("a", "First section.")] }, { blocks: [{ id: "p", type: "paragraph" }, block("b", "Second section.")] }] };
  assert.deepEqual(lessonMeanings(["osmosis"], wordsNear(saved, "p")), { term: "Osmosis", meanings: [{ definition: "Second section.", examples: [] }] });
  assert.equal(lessonMeanings(["cells", "cell"], wordsNear(saved, "p"))?.term, "Cell");
  assert.equal(lessonMeanings(["leaf"], wordsNear(saved, "p")), null);
  const root = { id: "r", term: "Root", definition: "Part of a plant.", examples: ["The root is wet."], otherMeanings: [{ id: "o", definition: "Where something begins." }] };
  assert.deepEqual(lessonMeanings(["root"], [root])?.meanings, [{ definition: "Part of a plant.", examples: ["The root is wet."] }, { definition: "Where something begins.", examples: [] }]);
});

test("words: what a lesson gives beside a definition goes into the glossary, and a second time changes nothing", () => {
  const image = { url: "https://example.org/a.png", alt: "A root.", credit: { title: "Root", sourceUrl: "https://example.org", licence: "CC BY 4.0" } };
  const studied = { id: "r", type: "teaching-pattern", pattern: "learn-the-words-first", props: { terms: [{ id: "t", term: "Root", definition: "Part of a plant.", examples: ["The root is wet."], note: "A note.", image, origin: "Old English.", otherMeanings: [{ id: "o", definition: "Where something begins.", examples: ["The root of it."] }] }] } };
  const words = lessonWords({ vocabulary: [{ term: "Root", definition: "Part of a plant." }], sections: [{ blocks: [studied] }] });
  assert.deepEqual(words, [{ term: "Root", definition: "Part of a plant.", details: { examples: ["The root is wet."], note: "A note.", image }, origin: "Old English.", others: [{ definition: "Where something begins.", examples: ["The root of it."] }] }]);
  const first = entry("Root", "Part of a plant.", { definitionFrom: "lesson-a", otherMeanings: [{ from: "lesson-a", definition: "Where something begins." }, { definition: "By hand." }] });
  const changed = { ...first, ...planWords(words, [first], "lesson-a").change[0] };
  assert.deepEqual([changed.details.note, changed.origin], ["A note.", "Old English."]);
  assert.deepEqual(planWords(words, [changed], "lesson-a").change, []);
  // The order of the meanings alone is no change.
  assert.deepEqual(planWords(words, [{ ...changed, otherMeanings: [...changed.otherMeanings].reverse() }], "lesson-a").change, []);
});

test("words: a meaning from the glossary goes into the lesson where it was chosen, and nowhere else", () => {
  const saved = { title: "T", vocabulary: [{ term: "osmosis", definition: "Old." }, { term: "Cell", definition: "Old." }], sections: [{ blocks: [learn("a", [{ term: "Osmosis", definition: "Old." }, { term: "Cell", definition: "Mine." }])] }] };
  const meaning = { definition: "New.", examples: ["An example."], origin: "From the Greek for push." };
  const before = structuredClone(saved);
  const next = updateWords(saved, [{ blockId: "a", termId: "a-0", meaning }])!;
  assert.deepEqual(saved, before);
  assert.deepEqual(next.vocabulary.map((word) => word.definition), ["New.", "Old."]);
  const [osmosis, cell] = (next.sections[0].blocks[0].props as { terms: { definition: string }[] }).terms;
  assert.deepEqual(osmosis, { id: "a-0", term: "Osmosis", ...meaning });
  assert.equal(cell.definition, "Mine.");
  assert.equal(sameMeaning(osmosis, [{ definition: "Other." }, { definition: "New." }], null, true), 1);
  assert.equal(sameMeaning(osmosis, [{ definition: "New.", note: "Only in the glossary." }], null, true), null);
  assert.equal(updateWords(saved, [{ blockId: "a", termId: "gone", meaning }]), null);
});

test("open dictionary: finds the meanings of a word, a phrase and a plural", async () => {
  assert.deepEqual(formsOf("Bodies"), ["bodies", "body", "bodie"]);
  const root = await lookUp("Root");
  assert.ok(root.meanings.length > 5 && root.meanings.some((meaning) => /plant/.test(meaning.definition)));
  assert.equal((await lookUp("arachnids")).word, "arachnid");
  assert.ok((await lookUp("cell wall")).meanings.length > 0);
  assert.deepEqual(await lookUp("constructor__"), { word: "constructor__", meanings: [] });
});

test("sentences: as many as the student likes, for the student alone", () => {
  let now = parseSentences("");
  now = addSentence(now, "root", " Roots drink\nwater. ");
  now = addSentence(now, "root", "Carrots are roots.");
  now = addSentence(now, "root/other", "Find the root cause.");
  assert.deepEqual(now, { written: { root: ["Roots drink water.", "Carrots are roots."], "root/other": ["Find the root cause."] } });
  assert.deepEqual(removeSentence(now, "root", 0).written.root, ["Carrots are roots."]);
  assert.deepEqual(parseSentences('{"written":{"a":"x","b":["y"]}}'), { written: { b: ["y"] } });
  // Nothing in the component or its store can reach the site.
  for (const file of ["src/hooks/use-sentences.ts", "src/components/teaching-patterns/learn-the-words-first.tsx"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /fetch\(|actions"|onResponse/);
  }
  const block = teachingPatternBlockSchema.parse({ id: "w", type: "teaching-pattern", pattern: "learn-the-words-first", props: { terms: [{ id: "a", term: "A", definition: "B" }] } });
  assert.equal(isEntryBlock(block), false);
  assert.deepEqual(cleanResponse(block, { a: "My sentence." }), { ok: true, answers: {} });
});

test("sentences: every word needs two different ones", () => {
  assert.deepEqual([[], ["a"], ["a", "b"], ["a", "b", "c"]].map(sentencesLeft), [2, 1, 0, 0]);
  assert.match(sentenceProblem([], "Two words"), /three words/);
  assert.match(sentenceProblem(["Roots drink water."], "roots drink  water"), /already/);
  assert.equal(sentenceProblem(["Roots drink water."], "The nuclei are small."), "");
  const now = { written: { root: ["Roots drink water."] } };
  assert.equal(addSentence(now, "root", "Roots drink water!"), now);
  assert.match(readFileSync("src/components/teaching-patterns/learn-the-words-first.tsx", "utf8"), /disabled=\{unfinished\.length > 0\} onClick=\{finish\}/);
});

test("words: they go into the glossary only when an Administrator publishes, after publishing worked", () => {
  const actions = readFileSync("src/app/study/lesson-actions.ts", "utf8");
  assert.match(actions, /const userId = await reviewerId\(\);[\s\S]*wordsNote\(userId, await publishLesson\(/);
  assert.doesNotMatch(readFileSync("src/lib/lessons/api.ts", "utf8"), /addWords/);
});
