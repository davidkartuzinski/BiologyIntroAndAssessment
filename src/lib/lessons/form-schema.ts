/**
 * What the editor's forms ask for, read from the lesson format itself. A field
 * added to a Teaching Pattern appears in its form without more code. Pure.
 */
import { z } from "zod";
import { TEACHING_PATTERNS, type PatternSlug } from "../../content/teaching-patterns/schema.ts";
import { lessonBlockSchema, lessonFileSchema } from "./format.ts";
import type { WorkingBlock } from "./working.ts";

export type FieldSchema = {
  type?: string;
  const?: unknown;
  enum?: string[];
  description?: string;
  default?: unknown;
  properties?: Record<string, FieldSchema>;
  required?: string[];
  items?: FieldSchema;
  minItems?: number;
  maxItems?: number;
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  maxLength?: number;
};

const read = (schema: z.ZodType) => z.toJSONSchema(schema, { io: "input" }) as FieldSchema;
const cache = new Map<string, FieldSchema | null>();

function findSchema(type: string, pattern: unknown): FieldSchema | null {
  if (type === "teaching-pattern") return Object.hasOwn(TEACHING_PATTERNS, String(pattern)) ? read(TEACHING_PATTERNS[pattern as PatternSlug].props) : null;
  const option = lessonBlockSchema.options.find((candidate) => "shape" in candidate && candidate.shape.type.value === type);
  return option ? read(option) : null;
}

/** The fields of one block. For a Teaching Pattern these are its props. Null for a kind this editor does not know. */
export function blockSchema(block: { type: string; pattern?: unknown }): FieldSchema | null {
  const key = `${block.type}/${block.type === "teaching-pattern" ? block.pattern : ""}`;
  if (!cache.has(key)) cache.set(key, findSchema(block.type, block.pattern));
  return cache.get(key) ?? null;
}

let lesson: FieldSchema | undefined;
export const lessonSchema = () => (lesson ??= read(lessonFileSchema));

const newId = () => crypto.randomUUID();

/** An empty value to start a form from: required fields only, each with a new ID where one is needed. */
export function emptyValue(schema: FieldSchema): unknown {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[0];
  switch (schema.type) {
    case "object":
      return Object.fromEntries((schema.required ?? []).map((key) => [key, key === "id" ? newId() : emptyValue(schema.properties?.[key] ?? {})]));
    case "array":
      return Array.from({ length: Math.max(schema.minItems ?? 0, 1) }, () => emptyValue(schema.items ?? {}));
    case "boolean":
      return false;
    case "integer":
      return schema.minimum ?? (schema.exclusiveMinimum === undefined ? 0 : schema.exclusiveMinimum + 1);
    default:
      return "";
  }
}

/** A new block of this kind, with nothing filled in yet. */
export function emptyBlock(type: string, pattern?: PatternSlug): Omit<WorkingBlock, "id"> {
  const value = emptyValue(blockSchema({ type, pattern }) ?? {}) as Record<string, unknown>;
  if (pattern) return { type, pattern, patternVersion: 1, props: value };
  const { id: _id, ...fields } = value;
  void _id;
  return { ...fields, type };
}

/** Any YouTube address, as copied from the address bar, the Share button or a Short, in the one form a lesson keeps. */
export function youTubeUrl(raw: string): string {
  const id = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:shorts\/|live\/|embed\/|watch\?(?:[^#\s]*&)?v=))([\w-]{11})(?![\w-])/.exec(raw.trim())?.[1];
  return id ? `https://www.youtube.com/watch?v=${id}` : raw;
}
