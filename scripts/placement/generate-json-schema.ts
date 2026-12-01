/**
 * Writes scripts/placement/placement-chapter.schema.json from the zod format in
 * src/lib/placement/format.ts, so editors can check chapter files as you type.
 * The importer's validator is the authority; it adds checks JSON Schema cannot
 * express (ids in order, title matching the syllabus, correct option present).
 *
 *   node scripts/placement/generate-json-schema.ts
 */
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { chapterFileSchema } from "../../src/lib/placement/format.ts";

const schema = z.toJSONSchema(chapterFileSchema, { io: "input" });
const out = new URL("./placement-chapter.schema.json", import.meta.url);
writeFileSync(out, `${JSON.stringify({ title: "Placement Test chapter file (placement-chNN.json)", ...schema }, null, 2)}\n`);
console.log(`Wrote ${out.pathname}`);
