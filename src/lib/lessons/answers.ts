/** Answers sent from a lesson for grading. Pure, so tests share it. */
import { createHash } from "node:crypto";
import type { EntryBlock } from "../../content/teaching-patterns/responses.ts";
import { TEACHING_PATTERNS } from "../../content/teaching-patterns/schema.ts";

export const isLessonQuestionId = (id: string) => id.startsWith("ls-");

/** Question IDs are only unique inside one lesson, so the subject and lesson are part of the stored ID. */
export const lessonQuestionId = (subject: string, lessonId: string, questionId: string) =>
  `ls-${createHash("sha256").update(JSON.stringify([subject, lessonId, questionId])).digest("hex").slice(0, 40)}`;

/** What to call an activity in a list. */
export function activityName(block: EntryBlock): string {
  const short = (text: string) => (text.length > 90 ? `${text.slice(0, 90).trimEnd()}…` : text);
  if (block.type === "real-world-exercise") return block.title;
  if (block.type === "question") return short(block.prompt);
  // Most patterns say what they are about in one of these.
  const about = ["topic", "claim", "misconception", "goal", "task", "skill", "object", "scenario"].map((prop) => (block.props as Record<string, unknown>)[prop]).find((value) => typeof value === "string");
  const { name } = TEACHING_PATTERNS[block.pattern];
  return about ? `${name}, “${short(String(about))}”` : name;
}
