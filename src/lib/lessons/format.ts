/**
 * The files the lesson API accepts: lesson/v1 and lesson-plan/v1.
 *
 * Pure and safe in a browser, so the guides, tests, API and lesson editor share it.
 * Unknown fields are refused, so a misspelt or misplaced field is reported
 * instead of being silently dropped.
 */
import { z } from "zod";
import { textBlockSchemas } from "../../content/schema.ts";
import { brokenLinks, mapFormatted } from "./rich-text.ts";
import { hasLiveCoach, httpsUrl, imageSchema, patternQuestionSchema, teachingPatternBlockSchema } from "../../content/teaching-patterns/schema.ts";

export const LESSON_FORMAT = "lesson/v1";
export const LESSON_PLAN_FORMAT = "lesson-plan/v1";
export const MAX_BODY_BYTES = 512 * 1024;

const slug = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "IDs use lowercase words joined by hyphens");
const line = z.string().trim().min(1, "must not be empty").max(300);
const text = z.string().trim().min(1, "must not be empty").max(4000);
const version = z.number().int().positive().max(100000);

/** Lessons name their sources once, and blocks point at them. Authored units use course-wide citations instead. */
const sourceIds = z.array(slug).max(10).default([]);
const noCitations = { citations: true } as const;
export const lessonBlockSchema = z.discriminatedUnion("type", [
  textBlockSchemas.heading.omit(noCitations).extend({ sourceIds }).strict(),
  textBlockSchemas.paragraph.omit(noCitations).extend({ sourceIds }).strict(),
  textBlockSchemas.list.omit(noCitations).extend({ sourceIds }).strict(),
  textBlockSchemas.quote.omit(noCitations).extend({ sourceIds }).strict(),
  textBlockSchemas.table.omit(noCitations).extend({ sourceIds }).strict(),
  textBlockSchemas.definitions.omit(noCitations).extend({ sourceIds }).strict(),
  textBlockSchemas.note.omit(noCitations).extend({ sourceIds }).strict(),
  z.strictObject({ id: slug, type: z.literal("image"), image: imageSchema, caption: text.optional(), sourceIds }),
  z.strictObject({
    id: slug,
    type: z.literal("article"),
    url: httpsUrl,
    title: line,
    creator: line,
    purpose: text.describe("Why to read it."),
    lookFor: z.array(line).max(8).default([]).describe("What to find in it."),
  }),
  z.strictObject({
    id: slug,
    type: z.literal("video"),
    url: z.string().max(300).regex(/^https:\/\/(www\.youtube\.com\/watch\?v=|youtu\.be\/)[\w-]{11}$/, "must be a YouTube link like https://www.youtube.com/watch?v=XXXXXXXXXXX, with nothing after the video ID"),
    title: line,
    creator: line,
    lookFor: z.array(line).min(1).max(8).describe("What to watch for, so the learner watches with a purpose."),
  }),
  z.strictObject({
    id: slug,
    type: z.literal("real-world-exercise"),
    title: line,
    purpose: text.describe("What it shows about the subject."),
    minutes: z.number().int().positive().max(600).optional(),
    materials: z.array(line).min(1).max(20),
    safety: z.array(line).min(1).max(10).describe("Hazards, and how to avoid them. If there are none, say so."),
    supervision: text.describe("Whether an adult must be there, and for which steps."),
    storageAndDisposal: text.describe("How to store things during the exercise, and clear up after it."),
    steps: z.array(text).min(1).max(20),
    reportPrompt: text.describe("What the learner writes about afterwards."),
    question: patternQuestionSchema.optional().describe("Add this when a teacher will grade the report."),
  }),
  z.strictObject({
    id: slug,
    type: z.literal("question"),
    question: patternQuestionSchema,
    prompt: text,
    parts: z.array(z.strictObject({ id: slug, prompt: text })).max(10).default([]).describe("Separate parts, each with its own answer box."),
  }),
  teachingPatternBlockSchema,
]);

/** A major section. It always opens with an overview that gives the wider context. */
const lessonSectionFileSchema = z.strictObject({
  id: slug,
  title: line,
  overview: z.array(text).min(1).max(6).describe("One paragraph per entry: what this section covers, and how it fits the whole subject."),
  blocks: z.array(lessonBlockSchema).min(1).max(100).describe("The section, in reading order."),
});

/**
 * What a Live Coach is told: the person outside the site who listens to the
 * learner. It can give answers away, so it sits in "private", never in props.
 */
const coachingSchema = z.strictObject({
  blockId: slug.describe("ID of an explain-it-to-someone or perform-and-report block in this lesson."),
  simpleExplanation: z.array(text).min(1).max(8).describe("The topic for a coach who knows nothing about it, one paragraph per entry."),
  expertExplanation: z.array(text).min(1).max(8).describe("The topic for a coach who already knows it well, one paragraph per entry."),
  listenFor: z.array(line).min(1).max(8).describe("Signs that the learner understands."),
});

export const lessonFileSchema = z.strictObject({
  format: z.literal(LESSON_FORMAT),
  subject: slug.describe("Subject ID, e.g. biology or mathematics."),
  id: slug.describe("Lesson ID. Never changes once used."),
  version: version.describe("Start at 1. Raise it whenever anything in the lesson changes."),
  // No default, for the same reason as "coaching" below: older lessons must keep their hash, and their stars.
  textFormat: z.literal("markdown").optional().describe("Add this to use *italic*, **bold** and [links](https://address) in lesson text."),
  title: line,
  summary: text,
  objectives: z.array(line).min(1).max(10).describe("What the learner will be able to do."),
  syllabusRefs: z.array(z.string().trim().min(1).max(40)).max(20).default([]).describe('Syllabus section numbers, e.g. "3.1".'),
  estimatedMinutes: z.number().int().positive().max(600).optional(),
  vocabulary: z.array(z.strictObject({ id: slug, term: line, definition: text })).max(40).default([]),
  sources: z
    .array(z.strictObject({ id: slug, title: line, creator: line, url: httpsUrl.optional(), where: line.optional().describe("Section or pages."), licence: line.optional() }))
    .max(50)
    .default([])
    .describe("Books, pages and syllabus documents used. Blocks point at them with sourceIds."),
  sections: z.array(lessonSectionFileSchema).min(1).max(20).describe("The major sections, like a textbook chapter."),
  private: z
    .strictObject({
      teacherNotes: text.optional(),
      marking: z
        .array(z.strictObject({ questionId: slug, questionVersion: z.number().int().positive(), modelAnswer: text, keyPoints: z.array(text).min(1).max(20), misconceptions: z.array(text).max(20).default([]) }))
        .max(100)
        .default([]),
      // No default: an empty list would change the hash of lessons saved before this existed, so resending one would be refused.
      coaching: z.array(coachingSchema).max(50).optional().describe("Guidance for the person outside the site who listens to the learner. One entry for each block that has one."),
    })
    .default({ marking: [] })
    .describe("Teacher only. Never sent to the learner. Every graded question needs its answer here."),
});

export const lessonPlanFileSchema = z.strictObject({
  format: z.literal(LESSON_PLAN_FORMAT),
  subject: slug,
  id: slug,
  version,
  lessonId: slug.describe("ID of a lesson in the same subject."),
  title: line,
  objectives: z.array(line).min(1).max(10),
  steps: z
    .array(
      z.strictObject({
        id: slug,
        title: line,
        minutes: z.number().int().positive().max(240),
        materials: z.array(line).max(20).default([]),
        blockId: slug.nullable().default(null).describe("ID of the lesson block used in this step, or null."),
        whatHappens: text,
      }),
    )
    .min(1)
    .max(30),
  private: z.strictObject({ teacherNotes: text.optional() }).default({}).describe("Teacher only."),
});

export type LessonBlock = z.infer<typeof lessonBlockSchema>;
export type LessonFile = z.infer<typeof lessonFileSchema>;
export type LessonPlanFile = z.infer<typeof lessonPlanFileSchema>;
export type LessonContent = LessonFile | LessonPlanFile;
export type LessonIssue = { path: string; message: string };
export type Checked<T> = { ok: true; value: T } | { ok: false; issues: LessonIssue[] };

const pathText = (path: PropertyKey[]) => path.map((part) => (typeof part === "number" ? `[${part}]` : `.${String(part)}`)).join("").replace(/^\./, "") || "(file)";

function schemaIssues(error: z.ZodError): LessonIssue[] {
  return error.issues.map((issue) => ({ path: pathText(issue.path), message: issue.message }));
}

function duplicateIssues(ids: { id: string; path: string }[], what: string): LessonIssue[] {
  const seen = new Set<string>();
  return ids.flatMap(({ id, path }) => {
    if (seen.has(id)) return [{ path, message: `Duplicate ${what} "${id}"` }];
    seen.add(id);
    return [];
  });
}

export function checkLesson(raw: unknown): Checked<LessonFile> {
  const parsed = lessonFileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, issues: schemaIssues(parsed.error) };
  const lesson = parsed.data;
  const blocks = lesson.sections.flatMap((section, sectionIndex) => section.blocks.map((block, index) => ({ block, path: `sections[${sectionIndex}].blocks[${index}]` })));
  // Sections and blocks share one set of IDs, because both become links on the page.
  const issues: LessonIssue[] = [
    ...duplicateIssues([...lesson.sections.map((section, index) => ({ id: section.id, path: `sections[${index}].id` })), ...blocks.map(({ block, path }) => ({ id: block.id, path: `${path}.id` }))], "section or block ID"),
    ...duplicateIssues(lesson.vocabulary.map((term, index) => ({ id: term.id, path: `vocabulary[${index}].id` })), "word ID"),
  ];
  issues.push(...duplicateIssues(lesson.sources.map((source, index) => ({ id: source.id, path: `sources[${index}].id` })), "source ID"));
  if (lesson.textFormat) {
    lesson.sections.forEach((section, index) =>
      mapFormatted(section, (words, path) => {
        for (const link of brokenLinks(words)) issues.push({ path: `sections[${index}].${path}`, message: `This link does not work: ${link}. Links must start with https://` });
        return words;
      }));
  }
  const knownSources = new Set(lesson.sources.map((source) => source.id));
  const termIds = new Set(lesson.vocabulary.map((term) => term.id));
  const questions: { id: string; version: number; path: string }[] = [];
  for (const { block, path } of blocks) {
    if ("sourceIds" in block) {
      for (const sourceId of block.sourceIds) if (!knownSources.has(sourceId)) issues.push({ path: `${path}.sourceIds`, message: `"${sourceId}" is not in sources` });
    }
    if (block.type === "definitions") {
      for (const termId of block.termIds) if (!termIds.has(termId)) issues.push({ path: `${path}.termIds`, message: `"${termId}" is not in vocabulary` });
    }
    if (block.type === "table" && block.rows.some((row) => row.length !== block.headers.length)) issues.push({ path: `${path}.rows`, message: "Every row needs one cell per header" });
    if (block.type === "question") issues.push(...duplicateIssues(block.parts.map((part, index) => ({ id: part.id, path: `${path}.parts[${index}].id` })), "part ID"));
    if ("question" in block && block.question) questions.push({ ...block.question, path: `${path}.question` });
  }
  issues.push(...duplicateIssues(questions.map(({ id, path }) => ({ id, path: `${path}.id` })), "question ID"));
  issues.push(...duplicateIssues(lesson.private.marking.map((entry, index) => ({ id: entry.questionId, path: `private.marking[${index}].questionId` })), "marking entry for"));
  for (const question of questions) {
    if (!lesson.private.marking.some((entry) => entry.questionId === question.id && entry.questionVersion === question.version)) {
      issues.push({ path: question.path, message: `Graded question "${question.id}" version ${question.version} needs its answer in private.marking` });
    }
  }
  lesson.private.marking.forEach((entry, index) => {
    if (!questions.some((question) => question.id === entry.questionId)) issues.push({ path: `private.marking[${index}].questionId`, message: `No block has the question "${entry.questionId}"` });
  });
  const coaching = lesson.private.coaching ?? [];
  issues.push(...duplicateIssues(coaching.map((entry, index) => ({ id: entry.blockId, path: `private.coaching[${index}].blockId` })), "coaching entry for"));
  coaching.forEach((entry, index) => {
    const block = blocks.find((candidate) => candidate.block.id === entry.blockId)?.block;
    const path = `private.coaching[${index}].blockId`;
    if (!block) issues.push({ path, message: `The lesson has no block "${entry.blockId}"` });
    else if (block.type !== "teaching-pattern" || !hasLiveCoach(block.pattern)) issues.push({ path, message: `Block "${entry.blockId}" has no coach. Only explain-it-to-someone and perform-and-report do.` });
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: lesson };
}

export function checkLessonPlan(raw: unknown): Checked<LessonPlanFile> {
  const parsed = lessonPlanFileSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, issues: schemaIssues(parsed.error) };
  const issues = duplicateIssues(parsed.data.steps.map((step, index) => ({ id: step.id, path: `steps[${index}].id` })), "step ID");
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: parsed.data };
}

/** A plan can only be checked against its lesson once that lesson is saved. */
export function checkPlanAgainstLesson(plan: LessonPlanFile, lesson: Pick<LessonFile, "sections"> | null): LessonIssue[] {
  if (!lesson) return [{ path: "lessonId", message: `Lesson "${plan.lessonId}" is not saved in ${plan.subject} yet. Save the lesson first.` }];
  const ids = new Set(lesson.sections.flatMap((section) => section.blocks.map((block) => block.id)));
  return plan.steps.flatMap((step, index) => (step.blockId && !ids.has(step.blockId) ? [{ path: `steps[${index}].blockId`, message: `The lesson has no block "${step.blockId}"` }] : []));
}

/** Resending the same version is safe; changed content needs a higher version. */
export function decideSave(latest: { version: number; hash: string } | null, next: { version: number; hash: string }): "insert" | "unchanged" | "conflict" {
  if (!latest || next.version > latest.version) return "insert";
  return next.version === latest.version && next.hash === latest.hash ? "unchanged" : "conflict";
}

/** Reads pasted or posted text. AI tools often wrap JSON in a ```json fence, which is removed. */
export function parseJsonText(raw: string): Checked<unknown> {
  const unfenced = raw.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n?```$/i, "$1");
  try {
    return { ok: true, value: JSON.parse(unfenced) };
  } catch (error) {
    return { ok: false, issues: [{ path: "(file)", message: `This is not valid JSON: ${error instanceof Error ? error.message : "it could not be read"}` }] };
  }
}
