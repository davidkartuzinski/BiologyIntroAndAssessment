/**
 * The private side of an activity: the answer for the grader, and what the
 * Live Coach reads. They are written beside the activity, but kept in the
 * lesson's "private" part, which students never receive. Pure.
 */
import { hasLiveCoach, TEACHING_PATTERNS, type PatternSlug } from "../../content/teaching-patterns/schema.ts";
import { lessonSchema, type FieldSchema } from "./form-schema.ts";
import type { WorkingBlock, WorkingLesson } from "./working.ts";

type Private = WorkingLesson["private"];
type Values = Record<string, unknown>;
export type TeacherParts = { marking: Values; coaching: Values };

export const patternOf = (block: { type: string; pattern?: unknown }): PatternSlug | null =>
  block.type === "teaching-pattern" && Object.hasOwn(TEACHING_PATTERNS, String(block.pattern)) ? (block.pattern as PatternSlug) : null;

/** A question is always graded. Other activities can be. */
export const mustGrade = (block: { type: string }) => block.type === "question";
export function canGrade(block: { type: string; pattern?: unknown }): boolean {
  const pattern = patternOf(block);
  return mustGrade(block) || block.type === "real-world-exercise" || Boolean(pattern && TEACHING_PATTERNS[pattern].canBeGraded);
}
export function hasCoach(block: { type: string; pattern?: unknown }): boolean {
  const pattern = patternOf(block);
  return Boolean(pattern && hasLiveCoach(pattern));
}

export function questionOf(block: { [field: string]: unknown }): { id: string; version: number } | null {
  const question = block.question as { id?: unknown; version?: unknown } | undefined;
  return question && typeof question.id === "string" ? { id: question.id, version: Number(question.version) || 1 } : null;
}

export const newQuestion = (lessonId: string) => ({ id: `${lessonId.slice(0, 60).replace(/-+$/, "")}-q-${crypto.randomUUID().slice(0, 8)}`, version: 1 });

const entrySchema = (list: "marking" | "coaching") => lessonSchema().properties?.private?.properties?.[list]?.items as FieldSchema;
export const markingSchema = () => entrySchema("marking");
export const coachingSchema = () => entrySchema("coaching");
export const MARKING_FIELDS = ["modelAnswer", "keyPoints", "misconceptions"];
export const COACHING_FIELDS = ["simpleExplanation", "expertExplanation", "listenFor"];

export function readParts(kept: Private, block: WorkingBlock): TeacherParts {
  const question = questionOf(block);
  return {
    marking: (question && kept.marking.find((entry) => entry.questionId === question.id)) || {},
    coaching: kept.coaching?.find((entry) => entry.blockId === block.id) ?? {},
  };
}

const isEmpty = (value: unknown): boolean => value === undefined || value === "" || (Array.isArray(value) && value.every(isEmpty));

function put<T extends Values>(list: T[], key: string, entry: T, keep: boolean): T[] {
  const at = list.findIndex((other) => other[key] === entry[key]);
  if (at < 0) return keep ? [...list, entry] : list;
  return keep ? list.map((other, index) => (index === at ? entry : other)) : list.filter((_, index) => index !== at);
}

/** The private part with what was written beside this activity. An empty entry is left out. */
export function withParts(kept: Private, block: WorkingBlock, parts: TeacherParts): Private {
  const question = questionOf(block);
  let next = kept;
  if (question) {
    const entry = { ...parts.marking, questionId: question.id, questionVersion: question.version };
    next = { ...next, marking: put(next.marking, "questionId", entry, !MARKING_FIELDS.every((field) => isEmpty(parts.marking[field]))) };
  }
  if (hasCoach(block)) {
    const entry = { ...parts.coaching, blockId: block.id };
    const coaching = put(next.coaching ?? [], "blockId", entry, !COACHING_FIELDS.every((field) => isEmpty(parts.coaching[field])));
    if (next.coaching || coaching.length > 0) next = { ...next, coaching };
  }
  return next;
}

/**
 * A graded question that was changed gets the next version, so an answer to the
 * old wording is never graded as an answer to the new one. "same" compares two blocks.
 */
export function raiseQuestions(working: WorkingLesson, before: WorkingLesson, same: (left: unknown, right: unknown) => boolean): WorkingLesson {
  const old = new Map(before.sections.flatMap((section) => section.blocks).flatMap((block) => { const question = questionOf(block); return question ? [[question.id, { block, version: question.version }] as const] : []; }));
  const raised = new Map<string, number>();
  const sections = working.sections.map((section) => ({
    ...section,
    blocks: section.blocks.map((block) => {
      const question = questionOf(block);
      const earlier = question && old.get(question.id);
      if (!question || !earlier || question.version !== earlier.version || same({ ...block, id: "" }, { ...earlier.block, id: "" })) return block;
      raised.set(question.id, question.version + 1);
      return { ...block, question: { ...question, version: question.version + 1 } };
    }),
  }));
  if (raised.size === 0) return working;
  const marking = working.private.marking.map((entry) => (raised.has(entry.questionId) ? { ...entry, questionVersion: raised.get(entry.questionId) } : entry));
  return { ...working, sections, private: { ...working.private, marking } };
}

/** A copied activity still has the question of the one it was copied from. The copy gets its own, with the same answer to start from. */
export function separateCopies(working: WorkingLesson): WorkingLesson {
  const seen = new Set<string>();
  const added: Private["marking"] = [];
  const sections = working.sections.map((section) => ({
    ...section,
    blocks: section.blocks.map((block) => {
      const question = questionOf(block);
      if (!question) return block;
      if (!seen.has(question.id)) {
        seen.add(question.id);
        return block;
      }
      const own = newQuestion(working.id);
      const answer = working.private.marking.find((entry) => entry.questionId === question.id);
      if (answer) added.push({ ...answer, questionId: own.id, questionVersion: own.version });
      seen.add(own.id);
      return { ...block, question: own };
    }),
  }));
  const hasCopies = sections.some((section, at) => section.blocks.some((block, index) => block !== working.sections[at].blocks[index]));
  return hasCopies ? { ...working, sections, private: { ...working.private, marking: [...working.private.marking, ...added] } } : working;
}
