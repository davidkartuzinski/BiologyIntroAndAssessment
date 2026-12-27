/** The fingerprint of a lesson, which shows whether two versions are the same. Server and tests only. */
import { createHash } from "node:crypto";
import { canonical } from "./canonical.ts";
import type { LessonContent } from "./format.ts";

export { canonical };

export const contentHash = (content: LessonContent) => createHash("sha256").update(canonical(content)).digest("hex");
