/**
 * What a student can write in each lesson block: the field names the
 * components use, each with a label for people who read the answers later.
 *
 * A field that is not listed here is not saved. When a component gets a new
 * field, add it here too (tests/published-lessons.test.ts compares them).
 *
 * Pure, so the server, browser and tests share it.
 */
import type { LessonBlock } from "../../lib/lessons/format.ts";
import type { TeachingPatternBlock } from "./schema.ts";

export type ResponseField = { key: string; label: string };
export type EntryBlock = Extract<LessonBlock, { type: "teaching-pattern" | "question" | "real-world-exercise" }>;

const MAX_LENGTH = 10_000;

function patternFields(block: TeachingPatternBlock): ResponseField[] {
  switch (block.pattern) {
    case "repeat-after-me":
      return block.props.lines.map((line, index) => ({ key: `line-${index + 1}`, label: line.text }));
    case "look-at-it-closely":
      return block.props.properties.map((property) => ({ key: property.id, label: property.label }));
    case "talking-heads":
      return [{ key: "rehearsals", label: "Runs done" }];
    case "prove-it-right-or-wrong":
      return [
        { key: "for", label: block.props.forPrompt ?? "Argue that it is right" },
        { key: "against", label: block.props.againstPrompt ?? "Argue that it is wrong" },
        { key: "verdict", label: "Which side convinced you?" },
        { key: "reason", label: "What convinced you?" },
      ];
    case "compare-and-contrast": {
      const { itemA, itemB, aspects } = block.props;
      return [
        ...aspects.flatMap((aspect, index) => [{ key: `aspect-${index + 1}-a`, label: `${aspect}: ${itemA}` }, { key: `aspect-${index + 1}-b`, label: `${aspect}: ${itemB}` }]),
        { key: "alike", label: "How are they alike?" },
        { key: "different", label: "How are they different?" },
      ];
    }
    case "sequence-it":
      return [{ key: "order", label: "Order of the steps" }, { key: "missing", label: "What is missing?" }];
    case "what-is-false":
      return [{ key: "first", label: "What do you think is wrong with it?" }, { key: "example", label: block.props.learnerPrompt ?? "Now give your own example." }];
    case "learn-the-words-first":
      return block.props.terms.map((term) => ({ key: term.id, label: `Your sentence with “${term.term}”` }));
    case "a-walk-through":
      return [{ key: "explanation", label: block.props.explainPrompt ?? "Explain the main steps in your own words." }];
    case "explain-it-to-someone":
      return [{ key: "explanation", label: "Your explanation" }, ...block.props.mustCover.map((item, index) => ({ key: `covered-${index + 1}`, label: item }))];
    case "perform-and-report":
      return [...block.props.checklist.map((item) => ({ key: item.id, label: item.criterion })), { key: "report", label: block.props.reportPrompt ?? "What went well, and what will you practise?" }];
    case "concept-associations":
      return block.props.items.map((item) => ({ key: item.id, label: item.text }));
    case "make-a-problem":
      return [{ key: "problem", label: "Your problem" }, { key: "solution", label: "Your solution, with every step" }];
    case "good-judgement":
      return block.props.scenarios.flatMap((scenario, index) => [{ key: `scenario-${index + 1}-action`, label: `${scenario.title}: the best action` }, { key: `scenario-${index + 1}-outcome`, label: `${scenario.title}: why` }]);
    case "break-it-into-parts":
      return [{ key: "parts", label: "The parts, in order" }, { key: "reason", label: "Why this order?" }];
  }
}

export function responseFields(block: EntryBlock): ResponseField[] {
  if (block.type === "teaching-pattern") return patternFields(block);
  if (block.type === "real-world-exercise") return [{ key: "report", label: block.reportPrompt }];
  return block.parts.length > 0 ? block.parts.map((part) => ({ key: part.id, label: part.prompt })) : [{ key: "answer", label: "Your answer" }];
}

/** Saved beside the answers. Answers are only put back into the same kind of block. */
export const blockKind = (block: EntryBlock) => (block.type === "teaching-pattern" ? block.pattern : block.type);

export const isEntryBlock = (block: LessonBlock): block is EntryBlock => block.type === "teaching-pattern" || block.type === "question" || block.type === "real-world-exercise";

/** Keeps only the fields this block has. Never trusts what a browser sent. */
export function cleanResponse(block: EntryBlock, raw: unknown): { ok: true; answers: Record<string, string> } | { ok: false; message: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, message: "The answer could not be read." };
  const answers: Record<string, string> = {};
  for (const { key, label } of responseFields(block)) {
    const value = Object.hasOwn(raw, key) ? (raw as Record<string, unknown>)[key] : undefined;
    if (typeof value !== "string" || !value) continue;
    if (value.length > MAX_LENGTH) return { ok: false, message: `This answer is too long to save: “${label}”. Keep it under ${MAX_LENGTH.toLocaleString("en-GB")} characters.` };
    answers[key] = value;
  }
  return { ok: true, answers };
}

/** "1. First\n2. Second", as saved by Break it into parts, back into its lines. */
export const partsFrom = (saved: string | undefined) => (saved ? saved.split("\n").map((line) => line.replace(/^\d+\. /, "")) : []);

/** The saved order, ignoring steps the lesson no longer has. New steps go last, and steps the learner removed stay removed. */
export function orderFrom(saved: string | undefined, start: string[], extra: string[]): { kept: string[]; removed: string[] } {
  if (saved === undefined) return { kept: start, removed: [] };
  const kept = saved.split(",").filter((id, index, all) => start.includes(id) && all.indexOf(id) === index);
  const rest = start.filter((id) => !kept.includes(id));
  // Without extra steps there is no Remove button, so a step that is not in the saved order can only be new.
  return extra.length > 0 ? { kept, removed: rest } : { kept: [...kept, ...rest], removed: [] };
}
