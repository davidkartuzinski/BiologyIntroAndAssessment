import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { activeHref, buildNav, type NavNode } from "../src/components/nav/nav-config.ts";
import { courseContent } from "../src/content/course.ts";
import { parseTestAccount } from "../src/lib/auth/roles.ts";
import { placementCsv, placementMarkdown } from "../src/lib/export/placement.ts";
import {
  canonical,
  checkImportTarget,
  imageStoragePath,
  planImport,
  sha256,
  toImportRows,
  validateChapterFile,
  type ChapterFile,
  type ExistingVersion,
} from "../src/lib/placement/format.ts";
import {
  SECTION_HEADINGS,
  chapterStatusText,
  confirmableMatches,
  describeAnswer,
  isAnswered,
  isChapterReleased,
  isChapterSubmitted,
  keyMatch,
  latestAttemptByQuestion,
  learnerChapterStatus,
  learnerResult,
  learnerResultText,
  normalisePlacementAnswer,
  reviewerResult,
  summarise,
  type AnswerKey,
  type LearnerQuestion,
  type PlacementExportRow,
  type ReviewOutcomeValue,
} from "../src/lib/placement/logic.ts";

const read = (path: string) => readFileSync(path, "utf8");
const topics = courseContent.syllabusTopics;
const SAMPLE_PATH = "scripts/placement/sample/placement-ch07.sample.json";
const sample = () => JSON.parse(read(SAMPLE_PATH));
/** A real-looking (non-sample) chapter 7 file built from the sample. */
const chapter7 = () => ({ ...sample(), sample: false });
const FILE = "placement-ch07.json";

const valid = (raw: unknown, fileName = FILE) => {
  const result = validateChapterFile(raw, fileName, topics);
  assert.ok(result.ok, result.ok ? "" : JSON.stringify(result.issues, null, 2));
  return result.file;
};
const problems = (raw: unknown, fileName = FILE) => {
  const result = validateChapterFile(raw, fileName, topics);
  assert.equal(result.ok, false, "expected the file to be refused");
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const has = (list: string[], pattern: RegExp) => assert.ok(list.some((line) => pattern.test(line)), `no problem matching ${pattern}:\n${list.join("\n")}`);

// 1. Chapter file format v2 ------------------------------------------------------

test("placement format: the committed sample is valid, marked as a sample, and uses every new field", () => {
  const file = valid(sample(), "placement-ch07.sample.json");
  assert.equal(file.sample, true);
  const [mc, fp] = file.questions;
  assert.equal(mc.type, "multiple_choice");
  assert.equal(mc.tier, "core");
  assert.equal(mc.skill, "recall");
  assert.equal(mc.syllabus_ref, "7.1");
  assert.equal(mc.allow_dont_know, true);
  assert.deepEqual(mc.image?.credit, { original: true });
  assert.equal(mc.type === "multiple_choice" && Boolean(mc.options[2].image?.credit && "licence" in mc.options[2].image.credit), true);
  assert.equal(fp.type, "first_principles");
  assert.equal(fp.first_principles, true);
  assert.ok(file.questions.every((question) => question.prompt.startsWith("[Sample]")));
});

test("placement format: tier, type and skill come only from the approved lists", () => {
  const badTier = chapter7();
  badTier.questions[0].tier = "extended";
  has(problems(badTier), /tier/);
  const badType = chapter7();
  badType.questions[1].type = "essay";
  has(problems(badType), /type/);
  const badSkill = chapter7();
  badSkill.questions[0].skill = "memory";
  has(problems(badSkill), /skill/);
  for (const skill of ["recall", "understanding", "application", "reasoning", "data_handling", "practical", "vocabulary"]) {
    const ok = chapter7();
    ok.questions[1].skill = skill;
    valid(ok);
  }
  for (const type of ["definition", "written", "imagine_use"]) {
    const ok = chapter7();
    ok.questions[1].type = type; // the first_principles flag may stay true on any type
    valid(ok);
  }
});

test("placement format: first_principles is required, and must be true for the first_principles type", () => {
  const off = chapter7();
  off.questions[1].first_principles = false;
  has(problems(off), /first_principles: must be true when type is "first_principles"/);
  const missing = chapter7();
  delete missing.questions[0].first_principles;
  has(problems(missing), /first_principles/);
});

test("placement format: syllabus_ref must be well formed and in the chapter", () => {
  const other = chapter7();
  other.questions[0].syllabus_ref = "6.1";
  has(problems(other), /syllabus_ref: "6\.1" must start with chapter 7/);
  const malformed = chapter7();
  malformed.questions[0].syllabus_ref = "seven";
  has(problems(malformed), /syllabus_ref looks like/);
});

test("placement format: file name, chapter and title must agree with the 21 syllabus topics", () => {
  has(problems(chapter7(), "placement-ch02.json"), /chapter: is 7 but the file name says chapter 2/);
  has(problems(chapter7(), "chapter7.json"), /must be placement-chNN\.json/);
  has(problems({ ...chapter7(), title: "Food" }), /title: must be "Human nutrition"/);
  has(problems(sample(), FILE), /only a \.sample\.json file may set "sample": true/);
  has(problems({ ...chapter7(), format: "placement-chapter/v1" }), /format/);
});

test("placement format: ids are stable pt-chNN-qNN, in order", () => {
  const out = chapter7();
  out.questions[1].id = "pt-ch07-q05";
  has(problems(out), /questions\[1\]\.id: must be "pt-ch07-q02"/);
  const wrong = chapter7();
  wrong.questions[0].id = "pt-ch01-q01";
  has(problems(wrong), /must be "pt-ch07-q01"/);
});

test("placement format: multiple choice needs 2–6 options, each with text or an image, and a real correct option", () => {
  const badKey = chapter7();
  badKey.questions[0].private.correct_option = "d";
  has(problems(badKey), /correct_option: "d" is not one of the options \(a, b, c\)/);
  const empty = chapter7();
  empty.questions[0].options[1] = { id: "b" };
  has(problems(empty), /each option needs text, an image, or both/);
  const pictureOnly = chapter7();
  pictureOnly.questions[0].options[2] = { id: "c", image: pictureOnly.questions[0].options[2].image };
  valid(pictureOnly);
  const dk = chapter7();
  dk.questions[0].options.push({ id: "d", text: "I don't know" });
  has(problems(dk), /do not add "I don't know" yourself/);
  const one = chapter7();
  one.questions[0].options = [{ id: "a", text: "Only" }];
  has(problems(one), /at least 2 options/);
});

test("placement format: other types cannot have options or a correct option", () => {
  const withOptions = chapter7();
  withOptions.questions[1].options = [{ id: "a", text: "x" }, { id: "b", text: "y" }];
  has(problems(withOptions), /options/);
  const withKey = chapter7();
  withKey.questions[1].private.correct_option = "a";
  has(problems(withKey), /correct_option/);
});

test("placement format: images need alt text and a safe path; credits are original or titled with an https source and licence", () => {
  const noAlt = chapter7();
  delete noAlt.questions[0].image.alt;
  has(problems(noAlt), /image\.alt/);
  const escape = chapter7();
  escape.questions[0].image.file = "../secret/plate.png";
  has(problems(escape), /inside the chapter folder/);
  const gif = chapter7();
  gif.questions[0].image.file = "images/ch07/plate.gif";
  has(problems(gif), /\.jpg, \.jpeg, \.png or \.webp/);
  const http = chapter7();
  http.questions[0].options[2].image.credit.source_url = "http://example.org/x";
  has(problems(http), /credit/);
  const noLicence = chapter7();
  delete noLicence.questions[0].options[2].image.credit.licence;
  has(problems(noLicence), /credit/);
  const notOriginal = chapter7();
  notOriginal.questions[0].image.credit = { original: false };
  has(problems(notOriginal), /credit/);
  const noAuthor = chapter7();
  delete noAuthor.questions[0].options[2].image.credit.author;
  valid(noAuthor); // author is optional
});

test("placement format: every private field is required, and private fields anywhere else are refused", () => {
  for (const field of ["model_answer", "key_points", "descriptors", "teaching_note"]) {
    const raw = chapter7();
    delete raw.questions[0].private[field];
    has(problems(raw), new RegExp(`private\\.${field}`));
  }
  const atQuestion = chapter7();
  atQuestion.questions[0].correct_option = "a";
  has(problems(atQuestion), /questions\[0\]\.correct_option: "correct_option" is private/);
  const inOption = chapter7();
  inOption.questions[0].options[0].correct = true;
  has(problems(inOption), /options\[0\]\.correct: "correct" is private/);
  const inImage = chapter7();
  inImage.questions[0].image.teaching_note = "leak";
  has(problems(inImage), /image\.teaching_note: "teaching_note" is private/);
  const unknown = chapter7();
  unknown.questions[0].hint = "extra";
  has(problems(unknown), /hint|Unrecognized key/i);
});

// 2. Import rows, hashing, plan ----------------------------------------------------

const resolver = (name: string) => imageStoragePath(7, sha256(name), "image/png");
const rowsFor = (mutate?: (file: ChapterFile) => void, resolve = resolver) => {
  const file = valid(chapter7());
  mutate?.(file);
  return toImportRows(file, resolve);
};
const stored = (rows = rowsFor()): ExistingVersion[] => rows.map((row) => ({ question_id: row.question_id, version: row.version, chapter: row.chapter, type: row.type, content_hash: row.content_hash }));

test("placement import rows: private text only in the separate key; labels and credits kept", () => {
  const file = valid(chapter7());
  const rows = toImportRows(file, resolver);
  const privateTexts = file.questions.flatMap((question) => [question.private.model_answer, question.private.teaching_note, ...question.private.key_points, ...question.private.misconceptions, ...Object.values(question.private.descriptors)]);
  for (const row of rows) {
    const { key, ...rest } = row;
    const visible = JSON.stringify(rest);
    for (const secret of privateTexts) assert.ok(!visible.includes(secret), `private text in question row: ${secret}`);
    assert.doesNotMatch(visible, /correct_option|model_answer|teaching_note|descriptors|key_points|misconceptions/);
    assert.ok(key.model_answer && key.teaching_note);
  }
  assert.equal(rows[0].key.correct_option, "a");
  assert.equal(rows[1].key.correct_option, null);
  assert.equal(rows[0].tier, "core");
  assert.equal(rows[1].first_principles, true);
  assert.match(rows[0].image!.path, /^ch07\/[0-9a-f]{64}\.png$/);
  assert.deepEqual(rows[0].image!.credit, { original: true });
  const credit = rows[0].options![2].image!.credit;
  assert.equal(credit && "licence" in credit ? credit.licence : "", "CC BY 4.0");
});

test("placement hashing: any change — wording, key, credit or image bytes — changes the hash; key order does not", () => {
  const base = rowsFor()[0].content_hash;
  assert.equal(rowsFor()[0].content_hash, base);
  assert.notEqual(rowsFor((file) => { file.questions[0].prompt += "?"; })[0].content_hash, base);
  assert.notEqual(rowsFor((file) => { file.questions[0].private.teaching_note += " More."; })[0].content_hash, base);
  assert.notEqual(rowsFor((file) => { file.questions[0].image!.credit = { title: "t", source_url: "https://example.org", licence: "CC0" }; })[0].content_hash, base);
  assert.notEqual(rowsFor(undefined, (name) => imageStoragePath(7, sha256(`${name}-other-bytes`), "image/png"))[0].content_hash, base);
  assert.equal(canonical({ b: 1, a: [{ d: 2, c: 3 }] }), canonical({ a: [{ c: 3, d: 2 }], b: 1 }));
});

test("placement plan: new, unchanged, version rules, and never deletes", () => {
  assert.deepEqual(planImport(rowsFor(), [], 7).entries.map((entry) => entry.status), ["new", "new"]);
  assert.deepEqual(planImport(rowsFor(), stored(), 7).entries.map((entry) => entry.status), ["unchanged", "unchanged"]);
  const changed = planImport(rowsFor((file) => { file.questions[0].prompt = "[Sample] Changed?"; }), stored(), 7).entries[0];
  assert.match(changed.status === "error" ? changed.message : "", /increase "version"/);
  const bumped = rowsFor((file) => { file.questions[0].prompt = "[Sample] Changed?"; file.questions[0].version = 2; });
  assert.deepEqual(planImport(bumped, stored(), 7).entries[0], { status: "new-version", id: "pt-ch07-q01", version: 2, from: 1 });
  const lower = planImport(rowsFor((file) => { file.questions[0].prompt = "x"; }), stored(bumped), 7).entries[0];
  assert.match(lower.status === "error" ? lower.message : "", /versions only increase/);
  const extra: ExistingVersion = { question_id: "pt-ch07-q03", version: 1, chapter: 7, type: "written", content_hash: "a".repeat(64) };
  assert.deepEqual(planImport(rowsFor(), [...stored(), extra], 7).notInFile, ["pt-ch07-q03"]);
});

test("placement importer: branch host only, never production; reads only .env.development.local; insert-only", () => {
  assert.equal(checkImportTarget("https://mmmkuyauhnismpxfrhhc.supabase.co", "mmmkuyauhnismpxfrhhc.supabase.co").ok, true);
  const prod = checkImportTarget("https://oupvhcgrklbedjixxjwv.supabase.co", "oupvhcgrklbedjixxjwv.supabase.co");
  assert.match(prod.ok ? "" : prod.message, /production database/);
  const unset = checkImportTarget("https://mmmkuyauhnismpxfrhhc.supabase.co", undefined);
  assert.match(unset.ok ? "" : unset.message, /PLACEMENT_IMPORT_ALLOWED_HOST/);
  const source = read("scripts/placement/import.ts");
  assert.match(source, /const ENV_FILE = "\.env\.development\.local"/);
  assert.doesNotMatch(source, /"\.env\.local"|process\.env\.(NEXT_PUBLIC_SUPABASE_URL|SUPABASE_)/);
  assert.doesNotMatch(source, /\.(delete|update|upsert|insert)\(/);
  assert.match(source, /upsert: false/); // images are never replaced
  assert.match(source, /MAX_IMAGE_BYTES/);
  assert.match(source, /sniffImageType\(bytes\)/);
  assert.match(source, /sample files are never applied/);
});

test("placement importer: a sample with --apply is refused and nothing is written", () => {
  let output = "";
  try {
    execFileSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "scripts/placement/import.ts", SAMPLE_PATH, "--allow-sample", "--apply"], { stdio: "pipe", encoding: "utf8", env: { PATH: process.env.PATH ?? "", NODE_ENV: "test" } });
  } catch (error) {
    output = `${(error as { stdout?: string }).stdout ?? ""}${(error as { stderr?: string }).stderr ?? ""}`;
  }
  assert.match(output, /sample files are never applied|PLACEMENT_IMPORT_ALLOWED_HOST|production/);
  assert.doesNotMatch(output, /Written:/);
});

// 3. Migration 0008 and the branch-only reset ---------------------------------------

test("placement migration: additive, private, permanent; checks enforce the approved lists and who may act", () => {
  const sql = read("supabase/migrations/0008_placement_test.sql");
  for (const table of ["placement_questions", "placement_answer_keys", "placement_chapter_submissions", "placement_chapter_releases"]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${table} from anon, authenticated`));
    assert.match(sql, new RegExp(`'${table}'`)); // permanent-history trigger
  }
  assert.doesNotMatch(sql, /create policy/i);
  assert.doesNotMatch(sql, /security definer/i);
  assert.doesNotMatch(sql, /\b(drop table|delete from|truncate|update public\.)/i);
  assert.match(sql, /tier in \('core', 'supplement'\)/);
  assert.match(sql, /'definition', 'multiple_choice', 'written', 'first_principles', 'imagine_use'/);
  assert.match(sql, /'recall', 'understanding', 'application', 'reasoning', 'data_handling', 'practical', 'vocabulary'/);
  assert.match(sql, /type <> 'first_principles' or first_principles/);
  assert.match(sql, /only the learner can submit her own chapter/);
  assert.match(sql, /only her assigned reviewer can reopen a chapter/);
  assert.match(sql, /only her assigned reviewer can release results/);
  assert.match(sql, /'placement-images', 'placement-images', false, 2097152/);
  assert.match(sql, /check \(assistance is not null or question_id like 'pt-%'\)/);
  assert.match(sql, /revoke execute on function public\.placement_import\(jsonb\) from public, anon, authenticated/);
  const questions = sql.slice(sql.indexOf("create table if not exists public.placement_questions"), sql.indexOf("create index if not exists placement_questions_chapter_idx"));
  assert.doesNotMatch(questions, /correct_option|model_answer|teaching_note|descriptors|key_points|misconceptions/);
});

test("placement reset script: branch only, refuses production and any data, never a migration", () => {
  const sql = read("supabase/maintenance/branch-only-reset-0008.sql");
  assert.match(sql, /user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u/); // Lauren's production id => stop
  assert.match(sql, /STOPPED: this looks like PRODUCTION/);
  for (const table of ["placement_questions", "placement_answer_keys", "placement_chapter_submissions"]) assert.match(sql, new RegExp(`STOPPED: ${table} has rows`));
  assert.match(sql, /STOPPED: placement attempts exist/);
  assert.match(sql, /^begin;$/m);
  assert.match(sql, /^commit;$/m);
  assert.doesNotMatch(sql, /drop table if exists public\.(question_attempts|human_reviews|answer_replies|answer_drafts|reply_reads|glossary_entries)/);
  assert.ok(!readdirSync("supabase/migrations").some((name) => /reset/.test(name)));
});

// 4. What Lauren can see ----------------------------------------------------------

const q = (over: Partial<LearnerQuestion> = {}): LearnerQuestion => ({
  id: "pt-ch07-q01", version: 1, chapter: 7, position: 1, type: "multiple_choice", prompt: "p", image: null,
  options: [{ id: "a", text: "A", image: null }, { id: "b", text: "B", image: null }], parts: [], allowDontKnow: true, ...over,
});

test("placement answers: options, 'I don't know' on every type, and written parts", () => {
  assert.deepEqual(normalisePlacementAnswer({ choice: "a" }, q()), { ok: true, answer: { text: "", parts: {}, choice: "a" } });
  assert.equal(normalisePlacementAnswer({ choice: "z" }, q()).ok, false);
  assert.deepEqual(normalisePlacementAnswer({ choice: "dont-know", text: "x" }, q({ type: "written", options: null })), { ok: true, answer: { text: "", parts: {}, choice: "dont-know" } });
  assert.equal(normalisePlacementAnswer({ choice: "dont-know" }, q({ allowDontKnow: false })).ok, false);
  const parts = q({ type: "definition", options: null, parts: [{ id: "a", label: "A", prompt: "p" }] });
  assert.deepEqual(normalisePlacementAnswer({ parts: { a: " term ", x: "no" } }, parts), { ok: true, answer: { text: "", parts: { a: "term" } } });
  assert.equal(isAnswered({ text: "", parts: {}, choice: "dont-know" }, q()), true);
  assert.equal(isAnswered({ text: "", parts: {} }, q()), false);
});

test("placement learner page: friendly section headings by type, in order", () => {
  assert.deepEqual(SECTION_HEADINGS, [
    { type: "definition", heading: "Words to explain" },
    { type: "multiple_choice", heading: "Quick questions" },
    { type: "written", heading: "In your own words" },
    { type: "first_principles", heading: "Thinking it through" },
    { type: "imagine_use", heading: "Where might this help you?" },
  ]);
});

test("placement results: shown per question; only right / wrong / didn't know or an outcome label", () => {
  assert.equal(chapterStatusText(learnerChapterStatus(5, 5, 5, true, 0)), "Submitted · no results yet");
  assert.equal(chapterStatusText(learnerChapterStatus(5, 5, 5, true, 2)), "Submitted · 2 of 5 results available");
  assert.equal(chapterStatusText(learnerChapterStatus(5, 5, 5, true, 5)), "All results available");
  assert.equal(chapterStatusText(learnerChapterStatus(0, 0, 0, false, 0)), "Not available yet");
  assert.equal(chapterStatusText(learnerChapterStatus(5, 2, 2, false, 0)), "In progress · 2 of 5 submitted");
  assert.equal(learnerResultText(learnerResult("multiple_choice", { text: "", parts: {}, choice: "a" }, "clear")), "You answered: right");
  assert.equal(learnerResultText(learnerResult("multiple_choice", { text: "", parts: {}, choice: "b" }, "revisit")), "You answered: wrong");
  assert.equal(learnerResultText(learnerResult("multiple_choice", { text: "", parts: {}, choice: "dont-know" }, "not_assessed")), "You didn't know");
  assert.equal(learnerResultText(learnerResult("multiple_choice", { text: "", parts: {}, choice: "a" }, null)), "Not yet reviewed");
  assert.equal(learnerResultText(learnerResult("written", { text: "x", parts: {} }, "developing")), "Incomplete, needs more");
  // The learner result has no field that could carry the key or David's note.
  assert.deepEqual(Object.keys(learnerResult("multiple_choice", undefined, "clear")).sort(), ["kind", "result"]);
  // Written: the label and the agreed public message only.
  assert.deepEqual(Object.keys(learnerResult("written", undefined, "clear")).sort(), ["kind", "label", "message"]);
});

test("placement releases and submissions: latest row wins, so both are reversible and default off", () => {
  assert.equal(isChapterReleased([]), false);
  assert.equal(isChapterReleased([{ released: true, changedAt: "2026-12-01T10:00:00Z" }, { released: false, changedAt: "2026-12-01T11:00:00Z" }]), false);
  assert.equal(isChapterReleased([{ released: false, changedAt: "2026-12-01T10:00:00Z" }, { released: true, changedAt: "2026-12-01T11:00:00Z" }]), true);
  assert.equal(isChapterSubmitted([{ event: "submitted", createdAt: "2026-12-01T10:00:00Z" }, { event: "reopened", createdAt: "2026-12-01T11:00:00Z" }]), false);
  assert.equal(isChapterSubmitted([{ event: "submitted", createdAt: "2026-12-01T12:00:00Z" }, { event: "reopened", createdAt: "2026-12-01T11:00:00Z" }]), true);
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

test("placement privacy: only answer-keys.ts reads the key table, and no learner file reaches reviewer-only code", () => {
  for (const file of walk("src")) {
    if (file === join("src", "lib", "placement", "answer-keys.ts")) continue;
    assert.doesNotMatch(read(file), /placement_answer_keys/, `${file} reads the private answer keys`);
  }
  const learnerFiles = [
    "src/app/study/placement/page.tsx",
    "src/app/study/placement-actions.ts",
    "src/components/placement/answer-box.tsx",
    "src/components/placement/chapter-buttons.tsx",
    "src/components/placement/placement-image.tsx",
    "src/app/study/messages/page.tsx",
    "src/app/study/reply-actions.ts",
  ];
  for (const file of learnerFiles) {
    assert.doesNotMatch(read(file), /answer-keys|placement-review-actions|review-buttons|placement-attempt-review|reviewerQuestions\(/, `${file} reaches reviewer-only code`);
  }
  // store.ts is shared: its reviewer query checks the role; learner reads use named columns without David's labels.
  const store = read("src/lib/placement/store.ts");
  assert.match(store, /export async function reviewerQuestions\(viewer: Viewer\)[^{]*\{\s*if \(viewer\.role !== "reviewer"\) throw/);
  const learnerColumns = /const LEARNER_COLUMNS = "([^"]+)"/.exec(store)?.[1] ?? "";
  assert.ok(learnerColumns.length > 0);
  assert.doesNotMatch(learnerColumns, /tier|skill|first_principles|syllabus_ref/);
  assert.doesNotMatch(store, /select\("\*"\)/);
});

test("placement privacy: Lauren's page never shows tier or skill, review notes, or results before release", () => {
  const page = read("src/app/study/placement/page.tsx");
  assert.doesNotMatch(page, /\.tier|\.skill|syllabusRef|firstPrinciples|comments|ReviewResultPanel/);
  // A result is computed only for questions whose result is visible to her.
  assert.match(page, /const result = visible\.has\(question\.id\) \? learnerResult\(question\.type, submitted\?\.answer, latestOutcome\(submitted\)\) : null/);
  assert.doesNotMatch(page, /state\.released/); // the old chapter release no longer decides anything
  // Placement reviews never count as "new feedback" elsewhere.
  assert.match(read("src/lib/attempts/learner-progress.ts"), /filter\(\(attempt\) => !isPlacementQuestionId\(attempt\.questionId\)\)/);
  assert.match(read("src/components/nav/nav-data.tsx"), /filter\(\(attempt\) => !isPlacementQuestionId\(attempt\.questionId\)\)/);
});

// 5. David: confirm matches, review, summary --------------------------------------------

const answerKey = (correct: string | null): AnswerKey => ({ correctOption: correct, modelAnswer: "m", keyPoints: ["k"], misconceptions: [], descriptors: { clear: "c", developing: "d", revisit: "r" }, teachingNote: "t" });
const attempt = (questionId: string, choice: string | undefined, outcome: ReviewOutcomeValue | null = null, n = 1) => ({
  id: `${questionId}-${n}`, questionId, attemptNumber: n, answer: { text: "", parts: {}, ...(choice ? { choice } : {}) },
  humanReviews: outcome ? [{ outcome, reviewedAt: "2026-12-01T10:00:00Z" }] : [],
});

test("placement confirm-all: only unreviewed multiple-choice answers that match the key", () => {
  const questions = [
    { id: "q1", type: "multiple_choice" as const },
    { id: "q2", type: "multiple_choice" as const },
    { id: "q3", type: "multiple_choice" as const },
    { id: "q4", type: "multiple_choice" as const },
    { id: "q5", type: "written" as const },
  ];
  const latest = latestAttemptByQuestion([
    attempt("q1", "a"), // matches -> confirm
    attempt("q2", "b"), // mismatch -> individual review
    attempt("q3", "dont-know"), // I don't know -> individual review
    attempt("q4", "a", "clear"), // already reviewed
    attempt("q5", undefined),
  ]);
  const keys = new Map([["q1", answerKey("a")], ["q2", answerKey("a")], ["q3", answerKey("a")], ["q4", answerKey("a")], ["q5", answerKey(null)]]);
  assert.deepEqual(confirmableMatches(questions, latest, keys).map((entry) => entry.id), ["q1-1"]);
  assert.equal(keyMatch(latest.get("q2")!.answer, keys.get("q2")), "does-not-match");
  assert.equal(keyMatch(latest.get("q3")!.answer, keys.get("q3")), "didnt-know");
  assert.match(read("src/app/study/placement-review-actions.ts"), /await addHumanReview\(viewer\.userId, attempt\.id, "clear", ""\)/); // explicit, re-checked per attempt
  assert.match(read("src/components/placement/review-buttons.tsx"), /Confirm all that match the key/);
});

test("placement summary: correct, incorrect and 'I don't know' counted separately, by tier and skill", () => {
  const rows = [
    { result: reviewerResult("multiple_choice", attempt("q1", "a", "clear")), tier: "core" as const, skill: "recall" as const },
    { result: reviewerResult("multiple_choice", attempt("q2", "b", "revisit")), tier: "core" as const, skill: "recall" as const },
    { result: reviewerResult("multiple_choice", attempt("q3", "dont-know")), tier: "supplement" as const, skill: "reasoning" as const },
    { result: reviewerResult("written", attempt("q4", undefined, "developing")), tier: "supplement" as const, skill: "reasoning" as const },
    { result: reviewerResult("written", undefined), tier: "core" as const, skill: "vocabulary" as const },
  ];
  assert.deepEqual(rows.map((row) => row.result), ["correct", "incorrect", "dont_know", "developing", "not_answered"]);
  const summary = summarise(rows);
  assert.equal(summary.all.correct, 1);
  assert.equal(summary.all.incorrect, 1);
  assert.equal(summary.all.dontKnow, 1);
  assert.equal(summary.all.written, 1);
  assert.equal(summary.all.notAnswered, 1);
  assert.deepEqual(summary.byTier.map((entry) => [entry.tier, entry.total]), [["core", 3], ["supplement", 2]]);
  assert.deepEqual(summary.bySkill.find((entry) => entry.skill === "reasoning"), { skill: "reasoning", total: 2, correct: 0, incorrect: 0, dontKnow: 1, notReviewed: 0, notAnswered: 0, written: 1 });
});

test("placement review form: multiple choice is Correct / Incorrect / Didn't know, and the note is private", () => {
  const form = read("src/components/attempts/review-forms.tsx");
  assert.match(form, /\{ value: "clear", label: "Correct" \}/);
  assert.match(form, /\{ value: "revisit", label: "Incorrect" \}/);
  assert.match(form, /\{ value: "not_assessed", label: "Didn't know" \}/);
  assert.match(form, /Private note — Lauren never sees this/);
  assert.match(form, /"Feedback for Lauren"/); // unchanged for the introductory assessment
});

// 6. Export and test accounts ---------------------------------------------------------

const exportRow = (over: Partial<PlacementExportRow> = {}): PlacementExportRow => ({
  chapter: 7, questionId: "pt-ch07-q01", questionText: "Which nutrient?\na) A\nb) B", tier: "core", type: "multiple_choice", firstPrinciples: false, skill: "recall", syllabusRef: "7.1",
  answer: describeAnswer(q(), { text: "", parts: {}, choice: "a" }), result: "Correct", category: "correct", released: false, overriddenKey: null,
  correctOption: "a) A", modelAnswer: "Carbohydrate gives energy.", keyPoints: ["Energy", "Respiration"], teachingNote: "Link to respiration | Chapter 12", ...over,
});

test("placement export: every required column per question, I don't know separate, teaching note labelled private", () => {
  const rows = [exportRow(), exportRow({ questionId: "pt-ch07-q02", type: "first_principles", firstPrinciples: true, tier: "supplement", skill: "reasoning", syllabusRef: "7.3", answer: "I don't know", result: "I don't know", category: "dont_know" })];
  const markdown = placementMarkdown(rows, new Map([[7, "Human nutrition"]]));
  assert.match(markdown, /## Placement Test/);
  assert.match(markdown, /### Chapter 7: Human nutrition/);
  assert.match(markdown, /\| ID \| Question \| Tier \| Type \| First principles \| Skill \| Syllabus \| Answer \| Result \| Visible to learner \| Private reviewer guidance: correct option \| Private reviewer guidance: model answer \| Private reviewer guidance: key points \| Private reviewer guidance: teaching note \|/);
  assert.match(markdown, /\| pt-ch07-q01 \| Which nutrient\? \/ a\) A \/ b\) B \| core \| multiple choice \| no \| recall \| 7\.1 \| a\) A \| Correct \| no \| a\) A \| Carbohydrate gives energy\. \| Energy; Respiration \| Link to respiration \\\| Chapter 12 \|/);
  assert.match(markdown, /\| pt-ch07-q02 \| [^|]+ \| supplement \| first principles \| yes \| reasoning \| 7\.3 \| I don't know \| I don't know \|/);
  assert.match(markdown, /Multiple choice \(1\): 1 correct · 0 incorrect · 0 I don't know · 0 overridden by David/);
  assert.match(markdown, /Written \(1\): 0 Correct · 0 Incomplete, needs more · 0 Restudy needed · 0 Not graded, not applicable · 1 I don't know · 0 not yet reviewed/);
  assert.match(markdown, /PRIVATE REVIEWER GUIDANCE — DO NOT SHARE WITH THE LEARNER/);
  const csv = placementCsv(rows);
  assert.match(csv, /^chapter,question_id,question,tier,type,first_principles,skill,syllabus_ref,answer,result,overridden_by_david,visible_to_learner,correct_option_private,model_answer_private,key_points_private,teaching_note_private$/m);
  assert.match(csv, /7,pt-ch07-q02,"Which nutrient\?\na\) A\nb\) B",supplement,first_principles,true,reasoning,7\.3,I don't know,I don't know,no,false,a\) A,Carbohydrate gives energy\.,Energy; Respiration,/);
});

test("placement export: test accounts are excluded, and the route builds placement rows", () => {
  const route = read("src/app/api/review/export/route.ts");
  assert.match(route, /const learners = assigned\.filter\(\(id\) => !tests\.has\(id\)\)/);
  assert.match(route, /placement\.csv/);
  // Real learners by default; a test account only when chosen on purpose.
  assert.match(route, /if \(testAccount && url\.searchParams\.get\("test"\) !== "1"\)/);
  assert.match(route, /canExport\(role, testAccount \? assigned : learners, learnerId\)/);
  assert.match(read("src/app/study/review/export/page.tsx"), /test: tests\.has\(id\)/);
});

test("test accounts: only public metadata testAccount === true counts", () => {
  assert.equal(parseTestAccount({ testAccount: true, role: "learner" }), true);
  for (const value of [{ testAccount: "true" }, { testAccount: 1 }, {}, null, undefined, "testAccount"]) assert.equal(parseTestAccount(value), false);
  assert.match(read("src/app/study/review/page.tsx"), /Test account/);
});

// 7. Menu ----------------------------------------------------------------------------

const outline = (nodes: NavNode[], depth = 0): string[] =>
  nodes.flatMap((node) => [`${"  ".repeat(depth)}${node.kind === "label" ? node.label.toUpperCase() : node.label}`, ...(node.kind === "group" ? outline(node.children, depth + 1) : [])]);

test("placement menu: Lauren has Placement Test below Messages and above COURSES; David has Placement Results", () => {
  assert.deepEqual(outline(buildNav("learner")).slice(0, 4), ["Student Dashboard", "  Messages", "  Placement Test", "  COURSES"]);
  const reviewer = outline(buildNav("reviewer"));
  const coach = reviewer.indexOf("Coach Dashboard");
  assert.deepEqual(reviewer.slice(coach, coach + 4), ["Coach Dashboard", "  Messages", "  Placement Results", "  Review Queue"]);
  assert.ok(!reviewer.includes("  Placement Test"));
  assert.ok(!outline(buildNav(null)).some((line) => /Placement/.test(line)));
  assert.equal(activeHref("/study/placement", buildNav("learner")), "/study/placement");
  assert.equal(activeHref("/study/review/placement", buildNav("reviewer")), "/study/review/placement");
  assert.match(read("src/app/study/placement/page.tsx"), /await requireRole\("learner"\)/);
  assert.match(read("src/app/study/review/placement/page.tsx"), /await requireRole\("reviewer"\)/);
});

test("placement: real chapter files are git-ignored; the sample and its images are committed", () => {
  assert.match(execFileSync("git", ["check-ignore", "content-private/placement/placement-ch07.json"], { encoding: "utf8" }), /content-private/);
  for (const path of [SAMPLE_PATH, "scripts/placement/sample/images/ch07/plate.png"]) {
    let ignored = true;
    try {
      execFileSync("git", ["check-ignore", "-q", path]);
    } catch {
      ignored = false;
    }
    assert.equal(ignored, false, path);
  }
});

// 8. Grouping, credits and file-name checks (chapter 1 photo questions) ----------------------

import { groupBySection } from "../src/lib/placement/logic.ts";

test("placement grouping: type headings in order, file order kept inside each, 'Where might this help you?' last", () => {
  // Shaped like chapter 1: photo questions appended at the end of the file.
  const order = [
    ["q01", "definition"], ["q02", "multiple_choice"], ["q03", "written"], ["q04", "imagine_use"], ["q05", "first_principles"],
    ["q06", "multiple_choice"], ["q07", "definition"], ["q29", "multiple_choice"], ["q30", "multiple_choice"], ["q34", "written"], ["q36", "first_principles"],
  ] as const;
  const groups = groupBySection(order.map(([id, type]) => ({ id, type })));
  assert.deepEqual(groups.map((group) => group.heading), ["Words to explain", "Quick questions", "In your own words", "Thinking it through", "Where might this help you?"]);
  assert.deepEqual(groups.map((group) => group.questions.map((question) => question.id)), [
    ["q01", "q07"],
    ["q02", "q06", "q29", "q30"], // the new photo questions join their section, after the earlier ones
    ["q03", "q34"],
    ["q05", "q36"],
    ["q04"],
  ]);
  assert.deepEqual(groupBySection([{ type: "written" as const }]).map((group) => group.heading), ["In your own words"]); // empty groups left out
  assert.match(read("src/app/study/placement/page.tsx"), /groupBySection\(shown\)/); // the chapter's questions, after her filter
});

test("placement credits: shown under the picture; the source link opens in a new tab safely and says so", () => {
  const component = read("src/components/placement/placement-image.tsx");
  assert.match(component, /<img[\s\S]*<ImageCredit credit=\{image\.credit\} \/>/); // caption after the image
  assert.match(component, /<figcaption/);
  assert.match(component, /target="_blank" rel="noopener noreferrer"/);
  assert.match(component, /\(opens in a new tab\)/);
  assert.match(component, /Original diagram/);
});

test("placement importer: warns when an image name differs only in letter case", () => {
  const source = read("scripts/placement/import.ts");
  assert.match(source, /letter case differs/);
  assert.match(source, /readdirSync\(dirname\(full\)\)/);
});

test("placement pictures: every picture opens the original full-resolution file in a viewer", () => {
  const component = read("src/components/placement/placement-image.tsx");
  assert.match(component, /<button\s+type="button"\s+onClick=\{open\}/); // keyboard and touch: a real button
  assert.match(component, /aria-label=\{`Enlarge picture: \$\{image\.alt\}`\}/);
  assert.match(component, /dialog\.current\?\.showModal\(\)/); // modal: Esc closes, focus stays inside
  assert.match(component, /event\.preventDefault\(\);\s*event\.stopPropagation\(\);/); // opening never picks an answer option
  assert.match(component, /createPortal\(/); // viewer sits outside the option label
  assert.match(component, /useSyncExternalStore/); // no server/browser mismatch
  assert.match(component, /"Actual size"/);
  assert.match(component, /max-w-none/); // actual size is not shrunk
  assert.match(component, /Open in new tab<span className="sr-only"> \(full resolution\)<\/span>/);
  // The viewer uses the same signed link to the original upload: no resized copy exists.
  assert.doesNotMatch(read("scripts/placement/import.ts"), /resize|sharp|thumbnail/i);
});

// 9. Per-question release and withdraw (migration 0009) -----------------------------------

import { resultVisible } from "../src/lib/placement/logic.ts";
import { newResultsLabel } from "../src/components/nav/nav-config.ts";

const at = (minute: number) => `2026-12-02T10:${String(minute).padStart(2, "0")}:00Z`;

test("per-question release: a result shows as soon as David reviews it", () => {
  assert.equal(resultVisible([], []), false); // not reviewed yet
  assert.equal(resultVisible([{ reviewedAt: at(1) }], []), true); // confirmed or marked -> visible at once
  // Since 2026-12-02 a graded answer shows at once, even mid-chapter (no chapter submission needed).
  assert.equal(resultVisible([], [{ event: "shown", changedAt: at(2) }]), false); // "show" cannot reveal an unreviewed answer
});

test("per-question withdraw: latest event wins; a new review or 'show again' brings it back", () => {
  const reviewed = [{ reviewedAt: at(1) }];
  assert.equal(resultVisible(reviewed, [{ event: "withdrawn", changedAt: at(2) }]), false);
  assert.equal(resultVisible(reviewed, [{ event: "withdrawn", changedAt: at(2) }, { event: "shown", changedAt: at(3) }]), true);
  assert.equal(resultVisible([...reviewed, { reviewedAt: at(4) }], [{ event: "withdrawn", changedAt: at(2) }]), true); // re-marked later
  assert.equal(resultVisible([...reviewed, { reviewedAt: at(2) }], [{ event: "withdrawn", changedAt: at(3) }]), false); // withdrawn after re-marking
});

test("per-question migration 0009: append-only, private, and only her reviewer may act", () => {
  const sql = read("supabase/migrations/0009_placement_result_visibility.sql");
  assert.match(sql, /create table if not exists public\.placement_result_visibility/);
  assert.match(sql, /event text not null check \(event in \('withdrawn', 'shown'\)\)/);
  assert.match(sql, /alter table public\.placement_result_visibility enable row level security/);
  assert.match(sql, /revoke all on public\.placement_result_visibility from anon, authenticated/);
  assert.match(sql, /before update or delete on public\.placement_result_visibility[\s\S]*prevent_history_change/);
  assert.match(sql, /only Placement Test results can be withdrawn or shown/);
  assert.match(sql, /placement_reviewer_may_act\(new\.changed_by, learner\)/);
  assert.doesNotMatch(sql, /create policy|security definer|drop table|delete from|truncate|alter table public\.(question_attempts|human_reviews|placement_chapter_releases)/i);
});

test("per-question actions: withdraw and show again are reviewer-only, add a row, and never edit", () => {
  const actions = read("src/app/study/placement-review-actions.ts");
  assert.match(actions, /export async function setResultVisibilityAction\(attemptId: string, visible: boolean\)/);
  assert.match(actions, /await addResultEvent\(viewer, String\(attemptId\), visible \? "shown" : "withdrawn"\)/);
  assert.doesNotMatch(actions, /setRelease|placement_chapter_releases/); // the chapter release control is gone
  const store = read("src/lib/placement/store.ts");
  assert.match(store, /if \(viewer\.role !== "reviewer"\) throw new StoreError\("Only the reviewer can withdraw or show results\."\)/);
  assert.match(store, /await attemptForReviewer\(viewer\.userId, attemptId\)/); // his assigned learner only
  assert.match(store, /from\("placement_result_visibility"\)\.insert\(/);
  assert.doesNotMatch(store, /placement_result_visibility"\)\.(update|delete|upsert)/);
  assert.match(read("src/components/placement/review-buttons.tsx"), /Withdraw result/);
  assert.doesNotMatch(read("src/components/placement/review-buttons.tsx"), /Release results|ReleaseButton/);
  // Confirm-all still records reviews, which now release each result at once.
  assert.match(actions, /await addHumanReview\(viewer\.userId, attempt\.id, "clear", ""\)/);
});

test("per-question new results: red dot on Placement Test, own results only, cleared only by Mark as read", () => {
  assert.equal(newResultsLabel(0), null);
  assert.equal(newResultsLabel(2), "New results: 2");
  const nav = read("src/components/nav/nav-data.tsx");
  assert.match(nav, /role === "learner" \? await unseenPlacementResultCount\(\{ userId, role \}\)/);
  const helper = read("src/lib/placement/learner-results.ts");
  assert.match(helper, /listOwnAttempts\(viewer\.userId\)/);
  assert.match(helper, /getSeenReviewIds\(viewer\.userId\)/);
  assert.match(helper, /if \(!resultVisible\(/); // only visible results can be "new"
  assert.doesNotMatch(helper, /answer-keys|answerKeys|comments/);
  // Opening a chapter no longer clears anything (2026-12-02): only Mark as read does.
  assert.doesNotMatch(read("src/components/placement/chapter-details.tsx"), /markFeedbackSeen|onToggle/);
  assert.match(read("src/components/nav/nav-config.ts"), /label: "Placement Test", href: "\/study\/placement", badge: "new-placement-results"/);
});

// 10. Export improvements (2026-12-02) ------------------------------------------------

import { buildExportMarkdown } from "../src/lib/export/markdown.ts";
import { placementCounts } from "../src/lib/export/placement.ts";
import { placementQuestionText } from "../src/lib/placement/logic.ts";
import { validateCourse as validateForExport } from "../src/content/validate.ts";

test("placement export: the Question column has the prompt, parts, options and picture descriptions", () => {
  const text = placementQuestionText({
    prompt: "Look at the photo.",
    image: { path: "ch01/x.jpg", alt: "A toad on the ground", credit: null },
    parts: [{ id: "a", label: "A", prompt: "Name the group." }, { id: "b", label: "B", prompt: "Give a reason." }],
    options: null,
  });
  assert.equal(text, "Look at the photo.\n[Picture: A toad on the ground]\nA. Name the group.\nB. Give a reason.");
  const mc = placementQuestionText({ prompt: "Which?", image: null, parts: [], options: [{ id: "a", text: "Toad", image: null }, { id: "b", text: null, image: { path: "p", alt: "A lizard", credit: null } }] });
  assert.equal(mc, "Which?\na) Toad\nb) [Picture: A lizard]");
});

test("placement export: headline counts split into multiple choice and written, by stored category", () => {
  const row = (type: "multiple_choice" | "written", category: PlacementExportRow["category"]) => exportRow({ type, category });
  const counts = placementCounts([
    row("multiple_choice", "correct"), row("multiple_choice", "incorrect"), row("multiple_choice", "dont_know"), row("multiple_choice", "not_reviewed"),
    row("written", "clear"), row("written", "developing"), row("written", "revisit"), row("written", "not_assessed"), row("written", "dont_know"), row("written", "not_reviewed"),
  ]);
  assert.equal(counts.multipleChoice, "Multiple choice (4): 1 correct · 1 incorrect · 1 I don't know · 1 not yet reviewed · 0 overridden by David");
  assert.equal(counts.written, "Written (6): 1 Correct · 1 Incomplete, needs more · 1 Restudy needed · 1 Not graded, not applicable · 1 I don't know · 1 not yet reviewed");
});

test("export header: says plainly that the Placement section has private guidance and must not be shared; marks test accounts", () => {
  const { course } = validateForExport(courseContent);
  const base = { unit: course.units[0], learnerLabel: "Lauren", attempts: [], exportedAt: new Date("2026-12-02T12:00:00Z"), timeZone: "Asia/Kuala_Lumpur", imagesIncluded: false };
  const withPlacement = buildExportMarkdown({ ...base, placement: [exportRow()], placementChapterTitles: new Map([[7, "Human nutrition"]]) });
  assert.match(withPlacement, /PRIVATE — REVIEWER ONLY\. This report contains private reviewer guidance\. Do not share it with the learner\./);
  assert.match(withPlacement, /- Private reviewer guidance for the introductory questions: not included/);
  assert.match(withPlacement, /- Placement Test section: \*\*includes private reviewer guidance\*\* \(answer key, model answers, key points, teaching notes\)\. Do not share with the learner\./);
  assert.doesNotMatch(withPlacement, /Private reviewer guidance included: no/); // the misleading line is gone
  assert.doesNotMatch(withPlacement, /TEST ACCOUNT/);
  const plain = buildExportMarkdown(base);
  assert.doesNotMatch(plain, /PRIVATE — REVIEWER ONLY|Placement Test section/); // nothing private, no warning
  const test = buildExportMarkdown({ ...base, testAccount: true });
  assert.match(test, /TEST ACCOUNT — not a real learner/);
  assert.match(test, /- Learner: Lauren \(TEST ACCOUNT\)/);
});

test("export form: real learners by default; a test account only after ticking 'Export a test account'", () => {
  const form = read("src/components/attempts/export-form.tsx");
  assert.match(form, /const \[useTest, setUseTest\] = useState\(real\.length === 0 && testAccounts\.length > 0\)/);
  assert.match(form, /\{useTest \? <input type="hidden" name="test" value="1" \/> : null\}/);
  assert.match(form, /Export a test account \(for testing only — the report is marked TEST ACCOUNT\)/);
  assert.match(form, /Placement Test section: always includes private reviewer guidance/);
});

test("placement export: blank lines in a prompt become one separator in the table cell", () => {
  const md = placementMarkdown([exportRow({ questionText: "Line one.\n\nLine two.\nA. Part" })], new Map([[7, "Human nutrition"]]));
  assert.match(md, /\| Line one\. \/ Line two\. \/ A\. Part \|/);
});

// 11. Per-learner chapter visibility (0010) -------------------------------------------------

import { visibleChapters, overriddenKey } from "../src/lib/placement/logic.ts";
import { checkProductionTarget, productionConfirmed, PRODUCTION_ENV_FILE } from "../src/lib/placement/format.ts";
import { resultWithOverride } from "../src/lib/export/placement.ts";

test("chapter visibility: hidden by default; latest row per chapter wins; switching off adds a row", () => {
  assert.deepEqual([...visibleChapters([])], []);
  const rows = [
    { chapter: 1, visible: true, changedAt: "2026-12-02T10:00:00Z" },
    { chapter: 2, visible: true, changedAt: "2026-12-02T10:00:00Z" },
    { chapter: 2, visible: false, changedAt: "2026-12-02T11:00:00Z" },
    { chapter: 3, visible: false, changedAt: "2026-12-02T10:00:00Z" },
    { chapter: 3, visible: true, changedAt: "2026-12-02T12:00:00Z" },
  ];
  assert.deepEqual([...visibleChapters(rows)].sort(), [1, 3]);
});

test("chapter visibility migration 0010: per learner, append-only, private, and only her assigned consented reviewer", () => {
  const sql = read("supabase/migrations/0010_placement_chapter_visibility.sql");
  assert.match(sql, /learner_clerk_user_id text not null,\s*chapter integer not null check \(chapter between 1 and 21\),\s*visible boolean not null,\s*changed_by text not null,\s*changed_at timestamptz not null default now\(\)/);
  assert.match(sql, /alter table public\.placement_chapter_visibility enable row level security/);
  assert.match(sql, /revoke all on public\.placement_chapter_visibility from anon, authenticated/);
  assert.match(sql, /before update or delete on public\.placement_chapter_visibility[\s\S]*prevent_history_change/);
  assert.match(sql, /placement_reviewer_may_act\(new\.changed_by, new\.learner_clerk_user_id\)/);
  assert.doesNotMatch(sql, /create policy|security definer|drop table|delete from|truncate|update public\./i);
});

test("chapter visibility: enforced on the server for the learner, not just hidden on screen", () => {
  const actions = read("src/app/study/placement-actions.ts");
  assert.equal(actions.match(/learnerVisibleChapters\(viewer, viewer\.userId\)\)\.has\(/g)?.length, 3); // saving, submitting one answer, submitting the chapter
  assert.match(actions, /This chapter is not open yet\./);
  assert.match(read("src/app/study/reply-actions.ts"), /viewer\.role === "learner" && !\(await learnerMaySeeQuestion\(viewer, placement\)/);
  const page = read("src/app/study/placement/page.tsx");
  assert.match(page, /loadedQuestions\.filter\(\(question\) => open\.has\(question\.chapter\)\)/);
  assert.match(page, /topics\.filter\(\(topic\) => open\.has\(topic\.number\)\)/);
  assert.match(read("src/lib/placement/learner-results.ts"), /allQuestions\.filter\(\(question\) => chapters\.has\(question\.chapter\)\)/);
  assert.match(read("src/lib/placement/store.ts"), /if \(placementMissing\(result\.error\)\) return new Set\(\);/); // 0010 missing => hidden
});

test("chapter visibility: the Placement Test menu item is hidden until a chapter is visible to her", () => {
  const withLink = outline(buildNav("learner"));
  assert.ok(withLink.includes("  Placement Test"));
  const hidden = outline(buildNav("learner", ["placement-test"]));
  assert.ok(!hidden.includes("  Placement Test"));
  assert.deepEqual(hidden.slice(0, 3), ["Student Dashboard", "  Messages", "  COURSES"]);
  assert.match(read("src/components/nav/nav-data.tsx"), /hiddenIds=\{role === "learner" && !placementOpen \? \["placement-test"\] : \[\]\}/);
});

test("chapter visibility: David switches each chapter per learner, with a confirmation", () => {
  const actions = read("src/app/study/placement-review-actions.ts");
  assert.match(actions, /export async function setChapterVisibilityAction\(learnerId: string, chapterValue: number, visible: boolean\)/);
  assert.match(read("src/lib/placement/store.ts"), /if \(viewer\.role !== "reviewer"\) throw new StoreError\("Only the reviewer can show or hide chapters\."\)/);
  assert.match(read("src/lib/placement/store.ts"), /from\("placement_chapter_visibility"\)\.insert\(\{ learner_clerk_user_id: learnerId, chapter, visible, changed_by: viewer\.userId \}\)/);
  const buttons = read("src/components/placement/review-buttons.tsx");
  assert.match(buttons, /Make visible to \$\{learnerName\}/);
  assert.match(buttons, /No other learner is affected/);
  assert.match(read("src/app/study/review/placement/page.tsx"), /<ChapterVisibilityButton learnerId=\{learner\.id\} learnerName=\{learner\.name\} chapter=\{topic\.number\} visible=\{open\.has\(topic\.number\)\} \/>/);
});

// 12. "Overridden by David" export marker ------------------------------------------------------

test("override marker: only reviewed multiple choice where David's result differs from the key", () => {
  const key = answerKey("a");
  assert.equal(overriddenKey("multiple_choice", attempt("q", "a", "revisit"), key), "correct"); // key matches, David: Incorrect
  assert.equal(overriddenKey("multiple_choice", attempt("q", "b", "clear"), key), "incorrect"); // key does not match, David: Correct
  assert.equal(overriddenKey("multiple_choice", attempt("q", "a", "clear"), key), null); // agrees
  assert.equal(overriddenKey("multiple_choice", attempt("q", "b", "revisit"), key), null); // agrees
  assert.equal(overriddenKey("multiple_choice", attempt("q", "dont-know", "not_assessed"), key), null); // "I don't know"
  assert.equal(overriddenKey("multiple_choice", attempt("q", "a"), key), null); // not reviewed
  assert.equal(overriddenKey("written", attempt("q", undefined, "clear"), answerKey(null)), null); // written
  assert.equal(resultWithOverride({ result: "Incorrect", overriddenKey: "correct" }), "Incorrect — Overridden by David (key: correct)");
  assert.equal(resultWithOverride({ result: "Correct", overriddenKey: null }), "Correct");
});

test("override marker: in the table, the multiple-choice count and the CSV", () => {
  const rows = [exportRow({ result: "Incorrect", category: "incorrect", overriddenKey: "correct" }), exportRow({ questionId: "pt-ch07-q02" })];
  const md = placementMarkdown(rows, new Map([[7, "Human nutrition"]]));
  assert.match(md, /\| Incorrect — Overridden by David \(key: correct\) \|/);
  assert.match(md, /Multiple choice \(2\): 1 correct · 1 incorrect · 0 I don't know · 1 overridden by David/);
  assert.match(placementCsv(rows), /,Incorrect,yes \(key: correct\),/);
  assert.match(read("src/app/api/review/export/route.ts"), /overriddenKey: overriddenKey\(question\.type, attempt, key\)/);
});

// 13. Importer production mode (tested without ever contacting production) -----------------------

test("production mode: only the production project, confirmed by typing its ref exactly", () => {
  assert.deepEqual(checkProductionTarget("https://oupvhcgrklbedjixxjwv.supabase.co"), { ok: true, host: "oupvhcgrklbedjixxjwv.supabase.co", ref: "oupvhcgrklbedjixxjwv" });
  const branch = checkProductionTarget("https://mmmkuyauhnismpxfrhhc.supabase.co");
  assert.match(branch.ok ? "" : branch.message, /not the production project/);
  assert.equal(checkProductionTarget(undefined).ok, false);
  assert.equal(productionConfirmed("oupvhcgrklbedjixxjwv", "oupvhcgrklbedjixxjwv"), true);
  assert.equal(productionConfirmed("  oupvhcgrklbedjixxjwv \n", "oupvhcgrklbedjixxjwv"), true);
  for (const typed of ["yes", "y", "", "OUPVHCGRKLBEDJIXXJWV", "oupvhcgrklbedjixxjw", null, undefined]) assert.equal(productionConfirmed(typed, "oupvhcgrklbedjixxjwv"), false);
  assert.equal(PRODUCTION_ENV_FILE, ".env.production-import.local");
  // The production settings file and the import log are git-ignored.
  for (const path of [".env.production-import.local", "content-private/placement/import-log.txt"]) {
    assert.match(execFileSync("git", ["check-ignore", path], { encoding: "utf8" }), new RegExp(path.replace(/\./g, "\\.")));
  }
});

test("production mode: opt-in, own settings file, URL only, typed at a terminal, samples refused, logged without keys", () => {
  const source = read("scripts/placement/import.ts");
  assert.match(source, /const production = args\.includes\("--target=production"\)/);
  assert.match(source, /readEnvFile\(PRODUCTION_ENV_FILE\)/);
  assert.doesNotMatch(source, /"\.env\.local"|process\.env\.(NEXT_PUBLIC_SUPABASE_URL|SUPABASE_)/); // never the app's production settings or the environment
  assert.match(source, /console\.log\(`Target: https:\/\/\$\{host\} \(PRODUCTION\)`\)/);
  for (const line of source.split("\n").filter((l) => /console\.(log|error)|logProduction\(/.test(l))) assert.doesNotMatch(line, /\bkey\b(?!s)/, line); // a key is never printed or logged
  assert.match(source, /if \(apply && !process\.stdin\.isTTY\) return fail\("Refusing: a production import must be confirmed by typing at an interactive Terminal\."\)/);
  assert.match(source, /prompt\.question\(/);
  assert.match(source, /if \(!productionConfirmed\(typed, ref\)\)/);
  assert.doesNotMatch(source, /--confirm|--yes|--force/); // no flag can replace typing
  assert.match(source, /if \(production && allowSample\) return fail\("Refusing: sample files are never imported into production\."\)/);
  assert.match(source, /if \(file\.sample && production\)/);
  // Branch mode unchanged: production is still refused there.
  assert.match(source, /checkImportTarget\(env\.NEXT_PUBLIC_SUPABASE_URL, env\.PLACEMENT_IMPORT_ALLOWED_HOST\)/);
});

// 14. Answers submitted one at a time (2026-12-02) --------------------------------------------

import { RESULT_LABEL, answerLocked, lastReopenedAt } from "../src/lib/placement/logic.ts";

test("per-answer submit: a submitted answer is final until the reviewer reopens; drafts are never locked", () => {
  assert.equal(answerLocked(false, undefined, null), false); // only a draft: still hers to change
  assert.equal(answerLocked(false, at(1), null), true); // submitted on its own
  assert.equal(answerLocked(true, undefined, null), true); // whole chapter submitted
  assert.equal(answerLocked(false, at(1), at(2)), false); // reopened after it was submitted
  assert.equal(answerLocked(false, at(3), at(2)), true); // submitted again after the reopen
  assert.equal(lastReopenedAt([{ event: "submitted", createdAt: at(1) }, { event: "reopened", createdAt: at(2) }, { event: "reopened", createdAt: at(4) }]), at(4));
  assert.equal(lastReopenedAt([{ event: "submitted", createdAt: at(1) }]), null);
});

test("per-answer submit: progress counts submitted answers; Submit chapter is not required", () => {
  assert.equal(chapterStatusText(learnerChapterStatus(36, 10, 7, false, 0)), "In progress · 7 of 36 submitted");
  assert.equal(chapterStatusText(learnerChapterStatus(36, 10, 7, false, 3)), "In progress · 7 of 36 submitted · 3 results available");
  assert.equal(chapterStatusText(learnerChapterStatus(36, 0, 0, false, 0)), "Not started · 36 questions");
  assert.match(read("src/components/placement/chapter-buttons.tsx"), /label="Submit chapter \(optional\)"/);
});

test("per-answer submit: the submit action creates an attempt (reaches the queue) without a chapter submission", () => {
  const actions = read("src/app/study/placement-actions.ts");
  const submitOne = actions.slice(actions.indexOf("export async function submitPlacementAnswerAction"), actions.indexOf("export async function submitChapterAction"));
  assert.match(submitOne, /if \(viewer\.role !== "learner"\)/);
  assert.match(submitOne, /learnerVisibleChapters\(viewer, viewer\.userId\)\)\.has\(question\.chapter\)/); // hidden chapters refused
  assert.match(submitOne, /if \(await isLocked\(viewer, question\)\) return \{ ok: false, message: "This answer has already been submitted\." \}/);
  assert.match(submitOne, /await submitAttempt\(\{ userId: viewer\.userId, questionId: question\.id/); // the attempt is what the queue lists
  assert.doesNotMatch(submitOne, /addChapterEvent/); // no chapter submission involved
  // Saving a draft is refused once that answer is locked; drafts are never attempts.
  const save = actions.slice(actions.indexOf("export async function savePlacementAnswerAction"), actions.indexOf("export async function submitPlacementAnswerAction"));
  assert.match(save, /if \(await isLocked\(viewer, question\)\) return \{ ok: false, message: "This answer has been submitted, so it is locked\." \}/);
  assert.doesNotMatch(save, /submitAttempt/);
});

test("per-answer submit: drafts stay private — the reviewer reads attempts only, never drafts", () => {
  for (const file of ["src/app/study/review/placement/page.tsx", "src/components/placement/placement-attempt-review.tsx", "src/app/study/review/page.tsx", "src/app/api/review/export/route.ts"]) {
    assert.doesNotMatch(read(file), /getDrafts|answer_drafts/, file);
  }
  // David's Placement lists are built from submitted attempts (reviewQueue), so a submitted answer appears in To review as "New answer".
  assert.match(read("src/lib/placement/reviewer-tracking.ts"), /reviewQueue\(viewer\.userId\)/);
  assert.doesNotMatch(read("src/lib/placement/reviewer-tracking.ts"), /getDrafts|answer_drafts/);
  assert.match(read("src/app/study/review/placement/page.tsx"), /"New answer"/);
});

test("per-answer submit: a partly answered chapter works for the reviewer and the export", () => {
  const page = read("src/app/study/review/placement/page.tsx");
  assert.match(page, /\{submittedCount\} of \{rows\.length\} submitted/);
  assert.match(page, /\{submittedCount > 0 \? <ReopenButton/);
  assert.equal(reviewerResult("written", undefined), "not_answered");
  assert.equal(RESULT_LABEL.not_answered, "Not answered");
  const counts = placementCounts([exportRow({ type: "multiple_choice", category: "not_answered" }), exportRow({ type: "written", category: "not_answered", result: "Not answered" })]);
  assert.match(counts.multipleChoice, /1 not answered/);
  assert.match(counts.written, /1 not answered/);
  // Reopening works for answers submitted one by one, not only after Submit chapter.
  assert.match(read("src/app/study/placement-review-actions.ts"), /if \(!anyLocked\) return \{ ok: false, message: "No submitted answers in this chapter to reopen\." \}/);
});

// 15. A graded answer shows to the learner at once (2026-12-02) ------------------------------------

test("graded at once: a reviewed answer is visible before the chapter is submitted; others stay hidden", () => {
  assert.equal(resultVisible([{ reviewedAt: at(1) }], []), true); // graded mid-chapter
  assert.equal(resultVisible([], []), false); // submitted but not graded yet
  assert.equal(resultVisible([{ reviewedAt: at(1) }], [{ event: "withdrawn", changedAt: at(2) }]), false); // withdrawn stays hidden
  assert.equal(resultVisible([{ reviewedAt: at(1) }], [{ event: "withdrawn", changedAt: at(2) }, { event: "shown", changedAt: at(3) }]), true);
  // The rule no longer looks at chapter submission anywhere it is used.
  for (const file of ["src/lib/placement/learner-results.ts", "src/app/study/review/placement/page.tsx", "src/components/placement/placement-attempt-review.tsx", "src/app/api/review/export/route.ts"]) {
    const text = read(file);
    assert.match(text, /resultVisible\(\s*(attempt\.humanReviews|row|[a-z.]+humanReviews)/, file);
    assert.doesNotMatch(text, /resultVisible\([^)]*submitted/, file);
  }
});

test("graded at once: hidden chapters still show nothing, and only her own results count", () => {
  const helper = read("src/lib/placement/learner-results.ts");
  assert.match(helper, /if \(!chapterOf\.has\(questionId\)\) continue; \/\/ chapter hidden from her \(0010\)/);
  assert.match(helper, /listOwnAttempts\(viewer\.userId\)/);
  assert.match(helper, /learnerVisibleChapters\(viewer, viewer\.userId\)/);
  // Other learners are still refused: every placement read checks the viewer.
  assert.match(read("src/lib/placement/store.ts"), /async function assertAccess\(viewer: Viewer, learnerId: string\)/);
  assert.match(read("src/lib/placement/store.ts"), /export async function resultEvents\(viewer: Viewer, learnerId: string\)[\s\S]*?await assertAccess\(viewer, learnerId\)/);
});

test("graded at once: the learner still sees only the outcome — never key fields or the private note", () => {
  const written = learnerResult("written", { text: "x", parts: {} }, "developing");
  assert.deepEqual(Object.keys(written).sort(), ["kind", "label", "message"]);
  const mc = learnerResult("multiple_choice", { text: "", parts: {}, choice: "b" }, "revisit");
  assert.deepEqual(mc, { kind: "mc", result: "wrong" });
  const page = read("src/app/study/placement/page.tsx");
  assert.doesNotMatch(page, /comments|answer-keys|descriptors|teaching|model_answer|modelAnswer|correctOption|key_points|keyPoints/);
  assert.match(page, /const result = visible\.has\(question\.id\) \? learnerResult\(question\.type, submitted\?\.answer, latestOutcome\(submitted\)\) : null/);
});

test("graded at once: the export's 'visible to learner' follows the same rule (and hidden chapters)", () => {
  const route = read("src/app/api/review/export/route.ts");
  assert.match(route, /released: Boolean\(attempt && open\.has\(question\.chapter\) && resultVisible\(attempt\.humanReviews, events\.get\(attempt\.id\) \?\? \[\]\)\)/);
  assert.match(route, /learnerVisibleChapters\(viewer, learnerId\)/);
});
