import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildGuides } from "../scripts/lessons/guides.ts";
import { LESSON_GUIDES, LESSON_STEPS, isLessonGuide } from "../src/lib/lessons/guide-files.ts";
import { courseContent } from "../src/content/course.ts";
import type { CourseInput } from "../src/content/schema.ts";
import { checkSequence, move, sameLine, shuffled } from "../src/content/teaching-patterns/logic.ts";
import { hasLiveCoach, PATTERN_SLUGS, TEACHING_PATTERNS, teachingPatternBlockSchema } from "../src/content/teaching-patterns/schema.ts";
import { validateCourse } from "../src/content/validate.ts";
import { checkLesson, checkLessonPlan, checkPlanAgainstLesson, decideSave, parseJsonText, type LessonFile } from "../src/lib/lessons/format.ts";
import { contentHash } from "../src/lib/lessons/hash.ts";
import { bearerKey, hashKey, newKey } from "../src/lib/lessons/keys.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests break valid files on purpose
type Loose = any;
const sample = (): Loose => JSON.parse(readFileSync("guides/sample-lesson.json", "utf8"));
const samplePlan = (): Loose => JSON.parse(readFileSync("guides/sample-lesson-plan.json", "utf8"));
const lessonOf = (raw: unknown): LessonFile => {
  const result = checkLesson(raw);
  assert.ok(result.ok, JSON.stringify(!result.ok && result.issues));
  return result.value;
};
const issuesOf = (raw: unknown) => {
  const result = checkLesson(raw);
  assert.equal(result.ok, false);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

test("patterns: all 15 from ellee.org exist, and each example is valid", () => {
  assert.equal(PATTERN_SLUGS.length, 15);
  for (const slug of PATTERN_SLUGS) {
    const parsed = teachingPatternBlockSchema.safeParse({ id: slug, type: "teaching-pattern", pattern: slug, props: TEACHING_PATTERNS[slug].example });
    assert.ok(parsed.success, `${slug}: ${parsed.error?.message}`);
  }
});

test("patterns: every one has a component of the documented name in the renderer", () => {
  const source = readFileSync("src/components/teaching-patterns/index.tsx", "utf8");
  for (const slug of PATTERN_SLUGS) assert.match(source, new RegExp(`case "${slug}":\\s+return <${TEACHING_PATTERNS[slug].component} `));
});

test("patterns: self-checking patterns cannot be graded, others can", () => {
  for (const slug of PATTERN_SLUGS) {
    const parsed = teachingPatternBlockSchema.safeParse({ id: "a", type: "teaching-pattern", pattern: slug, question: { id: "q", version: 1 }, props: TEACHING_PATTERNS[slug].example });
    assert.equal(parsed.success, TEACHING_PATTERNS[slug].canBeGraded, slug);
  }
});

test("patterns: a pattern can sit in the authored course content", () => {
  const input = structuredClone(courseContent) as CourseInput;
  input.units[0].sections[0].contentBlocks.push({ id: "try-it", type: "teaching-pattern", pattern: "make-a-problem", props: { topic: "Cells", requirements: ["One number"] } });
  assert.deepEqual(validateCourse(input).issues, []);
});

test("patterns: shuffling is stable and never shows the right order", () => {
  for (const ids of [["a", "b"], ["b", "a"], ["one", "two", "three"], ["s1", "s2", "s3", "s4", "s5"]]) {
    const items = ids.map((id) => ({ id }));
    const once = shuffled(items);
    assert.deepEqual(once, shuffled(items));
    assert.notDeepEqual(once, items);
    assert.deepEqual([...once].map((item) => item.id).sort(), [...ids].sort());
  }
});

test("patterns: sequence, copying and moving rules", () => {
  assert.deepEqual(checkSequence(["a", "b", "c"], ["x"], ["a", "b", "c"], ["x"]), { orderRight: true, extrasLeftIn: [], wronglyRemoved: [] });
  assert.deepEqual(checkSequence(["a", "b", "c"], ["x"], ["b", "a", "x"], ["c"]), { orderRight: false, extrasLeftIn: ["x"], wronglyRemoved: ["c"] });
  assert.equal(sameLine("  don’t  stop ", "Don't stop"), true);
  assert.equal(sameLine("Dont stop", "Don't stop"), false);
  assert.deepEqual(move([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(move([1, 2, 3], 0, -1), [1, 2, 3]);
});

test("lesson: the sample lesson and plan are valid and match each other", () => {
  const plan = checkLessonPlan(samplePlan());
  assert.ok(plan.ok);
  assert.deepEqual(checkPlanAgainstLesson(plan.value, lessonOf(sample())), []);
  plan.value.steps[0].blockId = "not-there";
  assert.match(checkPlanAgainstLesson(plan.value, lessonOf(sample()))[0].message, /not-there/);
  assert.match(checkPlanAgainstLesson(plan.value, null)[0].message, /Save the lesson first/);
});

test("lesson: every graded question needs an answer for the grader", () => {
  const missing = sample();
  missing.private.marking.pop();
  assert.match(issuesOf(missing).join(), /biology-diffusion-q2.*needs its answer/);
  const oldVersion = sample();
  oldVersion.private.marking[0].questionVersion = 2;
  assert.match(issuesOf(oldVersion).join(), /biology-diffusion-q1.*needs its answer/);
  const orphan = sample();
  orphan.private.marking[0].questionId = "other";
  assert.match(issuesOf(orphan).join(), /No block has the question "other"/);
});

test("lesson: Live Coach guidance is optional, and lessons saved without it keep their hash", () => {
  // The sample as it was before coaching and italics existed, and the hash it was saved with.
  const before = sample();
  before.sections[1].blocks.pop();
  delete before.private.coaching;
  delete before.textFormat;
  before.sections[0].blocks[1].text = before.sections[0].blocks[1].text.replaceAll("*", "");
  assert.equal(contentHash(lessonOf(before)), "4b3589b87c14835f2ed61ef4f46a52428d5928f69407f24a198fb3c13ff10ef4");
});

test("lesson: Live Coach guidance belongs to one block that has a coach, and stays private", () => {
  const entry = sample().private.coaching[0];
  const withCoaching = (coaching: unknown) => Object.assign(sample(), { private: { ...sample().private, coaching } });
  assert.match(issuesOf(withCoaching([{ ...entry, blockId: "not-there" }])).join(), /private\.coaching\[0\]\.blockId: The lesson has no block "not-there"/);
  assert.match(issuesOf(withCoaching([{ ...entry, blockId: "words-first" }])).join(), /has no coach/);
  assert.match(issuesOf(withCoaching([entry, entry])).join(), /Duplicate coaching entry for/);
  for (const field of ["simpleExplanation", "expertExplanation", "listenFor"]) assert.match(issuesOf(withCoaching([{ ...entry, [field]: [] }])).join(), new RegExp(field));
  const inProps = sample();
  inProps.sections[1].blocks[2].props.listenFor = ["leak"];
  assert.match(issuesOf(inProps).join(), /listenFor/);
  assert.deepEqual(PATTERN_SLUGS.filter(hasLiveCoach), ["explain-it-to-someone", "perform-and-report"]);
});

test("lesson: every section needs an overview", () => {
  const file = sample();
  delete file.sections[1].overview;
  assert.match(issuesOf(file).join(), /sections\[1\]\.overview/);
});

test("lesson: answers cannot hide in learner-visible blocks, and unknown fields are refused", () => {
  const file = sample();
  file.sections[1].blocks[1].modelAnswer = "leak";
  assert.match(issuesOf(file).join(), /modelAnswer/);
  const inProps = sample();
  inProps.sections[0].blocks[0].props.answer = "leak";
  assert.match(issuesOf(inProps).join(), /props.*answer/);
});

test("lesson: duplicate IDs, unknown words and unsafe links are refused", () => {
  const duplicate = sample();
  duplicate.sections[1].blocks[0].id = "words-first";
  assert.match(issuesOf(duplicate).join(), /Duplicate section or block ID "words-first"/);
  const word = sample();
  word.sections[0].blocks.push({ id: "defs", type: "definitions", title: "Words", termIds: ["osmosis"] });
  assert.match(issuesOf(word).join(), /"osmosis" is not in vocabulary/);
  for (const url of ["javascript:alert(1)", "https://example.com/watch?v=abcdefghijk", "https://www.youtube.com/watch?v=abc"]) {
    const video = sample();
    video.sections[0].blocks.push({ id: "vid", type: "video", url, title: "T", creator: "C", lookFor: ["x"] });
    assert.match(issuesOf(video).join(), /YouTube link/);
  }
});

test("lesson: sources must be listed, images need credit, exercises need supervision and clearing up", () => {
  const source = sample();
  source.sections[0].blocks[1].sourceIds = ["made-up"];
  assert.match(issuesOf(source).join(), /"made-up" is not in sources/);
  const image = sample();
  image.sections[0].blocks.push({ id: "pic", type: "image", image: { url: "https://example.org/a.png", alt: "A cell" } });
  assert.match(issuesOf(image).join(), /credit/);
  for (const field of ["safety", "supervision", "storageAndDisposal"]) {
    const exercise = sample();
    delete exercise.sections[1].blocks[0][field];
    assert.match(issuesOf(exercise).join(), new RegExp(field));
  }
});

test("saving: resending is safe, changed content needs a higher version", () => {
  const hash = contentHash(lessonOf(sample()));
  const reordered = Object.fromEntries(Object.entries(sample()).reverse());
  assert.equal(contentHash(lessonOf(reordered)), hash);
  assert.equal(decideSave(null, { version: 1, hash }), "insert");
  assert.equal(decideSave({ version: 1, hash }, { version: 1, hash }), "unchanged");
  assert.equal(decideSave({ version: 1, hash }, { version: 1, hash: "other" }), "conflict");
  assert.equal(decideSave({ version: 2, hash }, { version: 1, hash }), "conflict");
  assert.equal(decideSave({ version: 1, hash }, { version: 2, hash }), "insert");
});

test("import: JSON wrapped in a code fence is accepted, broken JSON is explained", () => {
  assert.deepEqual(parseJsonText('```json\n{"a":1}\n```'), { ok: true, value: { a: 1 } });
  const broken = parseJsonText("{a:1}");
  assert.ok(!broken.ok && /not valid JSON/.test(broken.issues[0].message));
});

test("keys: only the hash is kept, and only a well-formed header is read", () => {
  const { key, hash, hint } = newKey();
  assert.equal(hash, hashKey(key));
  assert.ok(key.endsWith(hint) && !hash.includes(key));
  assert.equal(bearerKey(`Bearer ${key}`), key);
  for (const header of [null, "", key, "Bearer something-else", `Basic ${key}`]) assert.equal(bearerKey(header), null);
});

test("guides: only the generated guides and the steps for making a lesson can be downloaded", () => {
  const generated = buildGuides();
  for (const name of LESSON_GUIDES) assert.ok(generated[name], name);
  for (const { file } of LESSON_STEPS) {
    assert.equal(isLessonGuide(file), true, file);
    assert.match(readFileSync(`guides/${file}`, "utf8"), /^# Step \d+: /, file);
  }
  for (const name of ["sample-lesson.json", "../README.md", "", "LESSON-INSTRUCTIONS.MD"]) assert.equal(isLessonGuide(name), false, name);
});

test("guides: the files in guides/ match the schemas (run npm run lessons:guides)", () => {
  for (const [name, content] of Object.entries(buildGuides())) assert.equal(readFileSync(`guides/${name}`, "utf8"), content, name);
});
