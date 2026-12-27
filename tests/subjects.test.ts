import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { buildNav } from "../src/components/nav/nav-config.ts";
import { askable, knownSubjects, NO_SUBJECTS, subjectsFor } from "../src/lib/subjects/rules.ts";

/** Subjects for each student (2026-12-27). */

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("subjects: a student has only what they were given, staff have every subject", () => {
  assert.deepEqual(subjectsFor("learner", NO_SUBJECTS), []);
  assert.deepEqual(subjectsFor("learner", { subjects: ["biology"], asked: ["chemistry"] }), ["biology"], "asking opens nothing");
  assert.deepEqual(subjectsFor("reviewer", NO_SUBJECTS), ["biology", "mathematics", "chemistry"]);
  assert.deepEqual(knownSubjects(["chemistry", "x", "biology", "biology", null]), ["biology", "chemistry"]);
});

test("subjects: a student can ask only for a subject with something to study", () => {
  assert.deepEqual(askable(NO_SUBJECTS, []), ["biology"]);
  assert.deepEqual(askable({ subjects: ["biology"], asked: [] }, []), []);
  assert.deepEqual(askable({ subjects: ["biology"], asked: ["mathematics"] }, ["mathematics", "biology"]), ["mathematics"]);
});

test("subjects: a hidden subject takes its whole menu with it", () => {
  assert.ok(!JSON.stringify(buildNav("learner", ["biology"])).includes("/study/units"));
});

test("subjects: every way to a lesson asks who is reading", () => {
  const store = read("src/lib/lessons/published.ts");
  assert.match(store, /export async function getPublished\(reader: Reader,[^\n]*\n  if \(!\(await canStudy\(reader, subject\)\)\) return null;/);
  assert.match(store, /getPublished\(\{ userId, role: "learner" \}/);
  const pages = readdirSync(new URL("../src/app", import.meta.url), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".tsx") || file.endsWith(".ts"));
  // The full list is for the Administrator's pages. Home uses only the subjects in it.
  assert.deepEqual(pages.filter((file) => /listAllPublished/.test(read(`src/app/${file}`))).sort(), ["study/page.tsx", "study/review/lessons/[kind]/[subject]/[id]/page.tsx", "study/review/lessons/page.tsx"]);
  assert.match(read("src/app/study/page.tsx"), /listAllPublished\(\)[^\n]*\.map\(\(lesson\) => lesson\.subject\)/);
  assert.match(read("src/app/api/lesson-images/[id]/route.ts"), /role === "learner" && !\(await studentMayReadImage[\s\S]*if-none-match/);
  // The whole dictionary is for the editors only.
  assert.deepEqual(pages.filter((file) => /loadGlossary/.test(read(`src/app/${file}`))).sort(), ["study/review/glossary/page.tsx", "study/review/lessons/edit/[subject]/[id]/page.tsx"]);
});

test("subjects: the Biology pages are for students of Biology", () => {
  for (const page of ["course", "resources", "placement", "units/[unitId]", "units/[unitId]/[sectionId]", "units/[unitId]/assessment"]) {
    assert.match(read(`src/app/study/${page}/page.tsx`), /await requireSubject\("biology"/, page);
  }
});

test("subjects: only an Administrator gives a subject, and a student only asks for themselves", () => {
  assert.match(read("src/app/study/admin/people/actions.ts"), /setSubjectsAction[\s\S]*if \(!viewer\.administrator\) return[\s\S]*setSubjects\(viewer\.userId/);
  assert.match(read("src/app/study/subject-actions.ts"), /if \(viewer\.role !== "learner"\) return[\s\S]*askForSubject\(viewer\.userId/);
});

test("subjects: the database checks answers, coaches, pictures and emails too", () => {
  const script = read("supabase/migrations/0020_student_subjects.sql");
  assert.equal(script.match(/public\.student_may_study\((?!p_site text|text)/g)?.length, 5);
  assert.match(script, /enable row level security[\s\S]*revoke all on public\.student_subjects from anon, authenticated/);
});
