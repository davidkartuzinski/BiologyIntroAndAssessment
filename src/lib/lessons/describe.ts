/** Describes the Teaching Patterns and file formats for other tools. Pure. */
import { z } from "zod";
import { hasLiveCoach, PATTERN_SLUGS, TEACHING_PATTERNS } from "../../content/teaching-patterns/schema.ts";
import { lessonFileSchema, lessonPlanFileSchema } from "./format.ts";

const jsonSchema = (schema: z.ZodType) => z.toJSONSchema(schema, { io: "input" });

export function describePatterns() {
  return PATTERN_SLUGS.map((slug) => {
    const { name, component, summary, useWhen, canBeGraded, version, props, example } = TEACHING_PATTERNS[slug];
    return { pattern: slug, name, component, summary, useWhen, canBeGraded, hasLiveCoach: hasLiveCoach(slug), version, props: jsonSchema(props), example };
  });
}

export const lessonJsonSchema = () => ({ title: "Lesson file (lesson/v1)", ...jsonSchema(lessonFileSchema) });
export const lessonPlanJsonSchema = () => ({ title: "Lesson plan file (lesson-plan/v1)", ...jsonSchema(lessonPlanFileSchema) });
