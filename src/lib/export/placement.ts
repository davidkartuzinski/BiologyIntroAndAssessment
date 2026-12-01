/**
 * Placement Test part of the reviewer export: one table per chapter, plus a
 * CSV for the ZIP. Pure. This section ALWAYS contains private reviewer
 * guidance (answer key, model answer, key points, teaching note), clearly
 * labelled; the report must never be shared with the learner.
 */
import { OUTCOME_LABELS } from "../attempts/logic.ts";
import type { PlacementExportRow } from "../placement/logic.ts";

const TYPE: Record<PlacementExportRow["type"], string> = {
  definition: "definition",
  multiple_choice: "multiple choice",
  written: "written",
  first_principles: "first principles",
  imagine_use: "imagine use",
};

export const PLACEMENT_PRIVATE_WARNING =
  "**PRIVATE REVIEWER GUIDANCE — DO NOT SHARE WITH THE LEARNER.** This Placement Test section includes the answer key (correct option), model answers, key points and teaching notes.";

/** Result text, with the override marker when David's result differs from the key. */
export function resultWithOverride(row: Pick<PlacementExportRow, "result" | "overriddenKey">) {
  return row.overriddenKey ? `${row.result} — Overridden by David (key: ${row.overriddenKey})` : row.result;
}

/** Table cell: one line, pipes escaped, so learner text cannot break the table. */
const cell = (value: string) => value.replace(/(\s*\r?\n\s*)+/g, " / ").replace(/\|/g, "\\|").trim() || "—";

const isMultipleChoice = (row: PlacementExportRow) => row.type === "multiple_choice";

/** Headline counts, split by kind of question. Counted by stored category, never by label text. */
export function placementCounts(rows: PlacementExportRow[]) {
  const n = (subset: PlacementExportRow[], category: PlacementExportRow["category"]) => subset.filter((row) => row.category === category).length;
  const mc = rows.filter(isMultipleChoice);
  const written = rows.filter((row) => !isMultipleChoice(row));
  const extra = (subset: PlacementExportRow[], skip: PlacementExportRow["category"][]) =>
    (["not_reviewed", "not_answered"] as const)
      .filter((category) => !skip.includes(category) && n(subset, category) > 0)
      .map((category) => ` · ${n(subset, category)} ${category === "not_reviewed" ? "not yet reviewed" : "not answered"}`)
      .join("");
  const overridden = mc.filter((row) => row.overriddenKey).length;
  return {
    multipleChoice: `Multiple choice (${mc.length}): ${n(mc, "correct")} correct · ${n(mc, "incorrect")} incorrect · ${n(mc, "dont_know")} I don't know${extra(mc, [])} · ${overridden} overridden by David`,
    written:
      `Written (${written.length}): ${n(written, "clear")} ${OUTCOME_LABELS.clear} · ${n(written, "developing")} ${OUTCOME_LABELS.developing} · ` +
      `${n(written, "revisit")} ${OUTCOME_LABELS.revisit} · ${n(written, "not_assessed")} ${OUTCOME_LABELS.not_assessed} · ` +
      `${n(written, "dont_know")} I don't know · ${n(written, "not_reviewed")} not yet reviewed${extra(written, ["not_reviewed"])}`,
  };
}

export function placementMarkdown(rows: PlacementExportRow[], chapterTitles: Map<number, string>): string {
  if (rows.length === 0) return "";
  const chapters = [...new Set(rows.map((row) => row.chapter))].sort((a, b) => a - b);
  const overall = placementCounts(rows);
  return [
    "## Placement Test",
    "",
    PLACEMENT_PRIVATE_WARNING,
    "",
    "Results are David's reviews: multiple choice is correct / incorrect / I don't know; other questions show his outcome. “I don't know” is counted separately from right and wrong. Columns headed “Private reviewer guidance” are not learner-facing.",
    "",
    `- ${overall.multipleChoice}`,
    `- ${overall.written}`,
    ...chapters.flatMap((chapter) => {
      const own = rows.filter((row) => row.chapter === chapter);
      const counts = placementCounts(own);
      return [
        "",
        `### Chapter ${chapter}: ${chapterTitles.get(chapter) ?? ""}`,
        "",
        `- Results visible to the learner: ${own.filter((row) => row.released).length} of ${own.length}`,
        `- ${counts.multipleChoice}`,
        `- ${counts.written}`,
        "",
        "| ID | Question | Tier | Type | First principles | Skill | Syllabus | Answer | Result | Visible to learner | Private reviewer guidance: correct option | Private reviewer guidance: model answer | Private reviewer guidance: key points | Private reviewer guidance: teaching note |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        ...own.map((row) =>
          `| ${row.questionId} | ${cell(row.questionText)} | ${row.tier} | ${TYPE[row.type]} | ${row.firstPrinciples ? "yes" : "no"} | ${row.skill} | ${row.syllabusRef} | ${cell(row.answer)} | ${resultWithOverride(row)} | ${row.released ? "yes" : "no"} | ${cell(row.correctOption ?? "")} | ${cell(row.modelAnswer)} | ${cell(row.keyPoints.join("; "))} | ${cell(row.teachingNote)} |`,
        ),
      ];
    }),
  ].join("\n");
}

const csvField = (value: string | number | boolean) => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** CSV for the ZIP. Columns ending "_private" are private reviewer guidance. */
export function placementCsv(rows: PlacementExportRow[]): string {
  const header = [
    "chapter", "question_id", "question", "tier", "type", "first_principles", "skill", "syllabus_ref", "answer", "result", "overridden_by_david", "visible_to_learner",
    "correct_option_private", "model_answer_private", "key_points_private", "teaching_note_private",
  ];
  return [
    header.join(","),
    ...rows.map((row) =>
      [
        row.chapter, row.questionId, row.questionText, row.tier, row.type, row.firstPrinciples, row.skill, row.syllabusRef, row.answer, row.result,
        row.overriddenKey ? `yes (key: ${row.overriddenKey})` : "no", row.released,
        row.correctOption ?? "", row.modelAnswer, row.keyPoints.join("; "), row.teachingNote,
      ].map(csvField).join(","),
    ),
  ].join("\n") + "\n";
}
