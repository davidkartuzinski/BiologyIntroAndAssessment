/** The fingerprint of a lesson, which shows whether two versions are the same. Server and tests only. */
import { createHash } from "node:crypto";
import type { LessonContent } from "./format.ts";

/** JSON with sorted keys, so the same content always gives the same hash. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).filter(([, child]) => child !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export const contentHash = (content: LessonContent) => createHash("sha256").update(canonical(content)).digest("hex");
