/**
 * A working copy: a lesson someone is still writing. It has the shape of a
 * lesson/v1 file, but parts may be empty or missing. The full checks run when
 * it is saved as a version (finishLesson, then checkLesson).
 *
 * Pure, so the editor, the server and the tests share it.
 */
import { z } from "zod";
import { TEACHING_PATTERNS, type PatternSlug } from "../../content/teaching-patterns/schema.ts";
import { LESSON_FORMAT, type LessonFile, type LessonIssue } from "./format.ts";

const slug = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const workingBlockSchema = z.looseObject({ id: slug, type: z.string().min(1).max(80) });
const workingSectionSchema = z.strictObject({ id: slug, title: z.string(), overview: z.array(z.string()), blocks: z.array(workingBlockSchema) });

export const workingLessonSchema = z.strictObject({
  format: z.literal(LESSON_FORMAT),
  subject: slug,
  id: slug,
  textFormat: z.literal("markdown").optional(),
  title: z.string().trim().min(1, "Give the lesson a title.").max(300),
  summary: z.string(),
  objectives: z.array(z.string()),
  syllabusRefs: z.array(z.string()),
  estimatedMinutes: z.number().optional(),
  vocabulary: z.array(z.looseObject({})),
  sources: z.array(z.looseObject({})),
  sections: z.array(workingSectionSchema),
  private: z.looseObject({ marking: z.array(z.looseObject({ questionId: z.string() })), coaching: z.array(z.looseObject({ blockId: z.string() })).optional() }),
});

export type WorkingBlock = z.infer<typeof workingBlockSchema>;
export type WorkingSection = z.infer<typeof workingSectionSchema>;
export type WorkingLesson = z.infer<typeof workingLessonSchema>;

export const newLesson = (subject: string, id: string, title: string): WorkingLesson => ({
  format: LESSON_FORMAT, subject, id, title, summary: "", objectives: [], syllabusRefs: [], vocabulary: [], sources: [], sections: [], private: { marking: [] },
});

export function toWorking(lesson: LessonFile): WorkingLesson {
  const { version: _version, ...rest } = lesson;
  void _version;
  return rest;
}

/** "Cells & tissues" becomes "cells-tissues". */
export function slugFrom(title: string): string {
  const plain = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return plain.slice(0, 60).replace(/-+$/, "") || "lesson";
}

/**
 * The file to check and save. An answer or coach guidance whose activity was
 * removed is left out here, not while writing, so undoing a removal loses nothing.
 */
export function finishLesson(working: WorkingLesson, version: number): unknown {
  const blocks = working.sections.flatMap((section) => section.blocks);
  const blockIds = new Set(blocks.map((block) => block.id));
  const questionIds = new Set(blocks.flatMap((block) => (block.question && typeof block.question === "object" && "id" in block.question ? [block.question.id] : [])));
  const { marking, coaching, ...notes } = working.private;
  return {
    ...working,
    version,
    private: {
      ...notes,
      marking: marking.filter((entry) => questionIds.has(entry.questionId)),
      ...(coaching ? { coaching: coaching.filter((entry) => blockIds.has(entry.blockId)) } : {}),
    },
  };
}

const BLOCK_NAMES: Record<string, string> = {
  heading: "Heading", paragraph: "Text", list: "List", quote: "Quote", note: "Note", table: "Table", definitions: "Word list", image: "Picture",
  article: "Article to read", video: "YouTube video", "real-world-exercise": "Real-world exercise", question: "Question",
};

export function blockName(block: { type: string; pattern?: unknown }): string {
  if (block.type === "teaching-pattern") return TEACHING_PATTERNS[block.pattern as PatternSlug]?.name ?? "Teaching Pattern";
  return BLOCK_NAMES[block.type] ?? block.type;
}

const FIELD_NAMES: Record<string, string> = {
  url: "Link", creator: "Made by", lookFor: "What to look for", minutes: "Minutes", storageAndDisposal: "Storing and clearing up", reportPrompt: "What the student writes afterwards",
  syllabusRefs: "Syllabus sections", estimatedMinutes: "Minutes to complete", objectives: "What students will be able to do", where: "Section or pages", licence: "Licence", termIds: "Words", vocabulary: "Words with a tooltip only", groupId: "Group", terms: "Words", term: "Word", definition: "Meaning", examples: "Example sentences", image: "Picture", origin: "Where the word comes from", explainedBelow: "Explained more fully below", otherMeanings: "Other meanings to show",
  modelAnswer: "Full answer", keyPoints: "What a correct answer must say", misconceptions: "Wrong answers to expect", simpleExplanation: "For a coach who knows nothing about it", expertExplanation: "For a coach who knows it well", listenFor: "Signs that the student understands",
};

/** What a writer reads for a field, in the forms and in the list of problems. "mustCover" becomes "Must cover". */
export const fieldName = (key: string) => FIELD_NAMES[key] ?? key.replace(/([A-Z])/g, " $1").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());

/** One thing to fix before a version can be saved, in words, with the part of the page it is about. */
export type Problem = { blockId: string | null; where: string; message: string };

const LESSON_FIELDS: Record<string, string> = { title: "Title", summary: "Summary", objectives: "What students will be able to do", syllabusRefs: "Syllabus sections", estimatedMinutes: "Minutes", vocabulary: "Words with a tooltip only", sources: "Sources", sections: "The lesson" };

function plainMessage(path: string, message: string): string {
  if (/^sections\[\d+\]\.overview$/.test(path)) return "Add an overview: a sentence or two on what this section covers and how it fits the subject.";
  if (/^sections\[\d+\]\.blocks$/.test(path)) return "This section is empty. Add something to it, or remove its title.";
  if (path === "sections") return "Add a section title and some text.";
  if (/needs its answer in private\.marking/.test(message)) return "This graded question has no answer for the grader.";
  if (/^Duplicate question ID/.test(message)) return "This is a copy of another graded question. Remove one of them.";
  if (/received undefined|must not be empty|^Too small: expected (string|array)/.test(message)) return "This is still empty.";
  return message;
}

/** An answer or coach guidance is written beside its activity, so that is where its problems are shown. */
function besideActivity(lesson: Parameters<typeof describeProblems>[0], issue: LessonIssue): LessonIssue {
  const [, list, index, field] = /^private\.(marking|coaching)\[(\d+)\]\.(.+)$/.exec(issue.path) ?? [];
  const entry = list === "marking" ? lesson.private?.marking[Number(index)] : lesson.private?.coaching?.[Number(index)];
  if (!entry) return issue;
  const isIt = (block: WorkingBlock) => ("blockId" in entry ? block.id === entry.blockId : (block.question as { id?: unknown } | undefined)?.id === entry.questionId);
  const section = lesson.sections.findIndex((candidate) => candidate.blocks.some(isIt));
  return section < 0 ? issue : { path: `sections[${section}].blocks[${lesson.sections[section].blocks.findIndex(isIt)}].${field}`, message: issue.message };
}

/** Turns what the format check reports into places a writer can find. */
export function describeProblems(lesson: Pick<WorkingLesson, "sections"> & Partial<Pick<WorkingLesson, "private">>, issues: LessonIssue[]): Problem[] {
  const problems = issues.map((issue): Problem => {
    const { path, message } = besideActivity(lesson, issue);
    const [, sectionIndex, rest] = /^sections\[(\d+)\]\.?(.*)$/.exec(path) ?? [];
    const section = lesson.sections[Number(sectionIndex)];
    if (!section) return { blockId: null, where: LESSON_FIELDS[path.split(/[.[]/)[0]] ?? "Teacher’s part", message: plainMessage(path, message) };
    const title = section.title.trim() || "Untitled section";
    const [, blockIndex, field = ""] = /^blocks\[(\d+)\]\.?(.*)$/.exec(rest) ?? [];
    const block = section.blocks[Number(blockIndex)];
    if (!block) return { blockId: section.id, where: rest === "title" ? "Section title" : title, message: rest === "title" ? "Give this section a title." : plainMessage(path, message) };
    const names = field.split(".").map((part) => /^([^[]*)(?:\[(\d+)\])?/.exec(part) ?? []).filter(([, name]) => name && !["props", "text"].includes(name)).map(([, name, index]) => `${fieldName(name)}${index === undefined ? "" : ` ${Number(index) + 1}`}`);
    return { blockId: block.id, where: [title, blockName(block), ...names].join(", "), message: plainMessage(path, message) };
  });
  // The same empty part can fail several rules at once.
  return problems.filter((problem, index) => problems.findIndex((other) => other.where === problem.where && other.message === problem.message) === index);
}
