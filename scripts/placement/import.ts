/**
 * Placement Test importer. Dry run by default; --apply writes.
 *
 *   Branch (default):
 *   npm run placement:import -- content-private/placement/placement-ch07.json [more files] [--apply]
 *   npm run placement:import -- scripts/placement/sample/placement-ch07.sample.json --allow-sample
 *
 *   Production (owner only, in their own Terminal):
 *   npm run placement:import -- content-private/placement/placement-ch01.json --target=production [--apply]
 *
 * Production mode: off unless --target=production. Reads ONLY
 * .env.production-import.local; the URL must be the production project.
 * Prints only the target URL (never a key). Always shows the dry-run report;
 * with --apply it then requires the project ref to be TYPED at an interactive
 * prompt (refused when not a terminal, so it cannot be scripted). Samples are
 * always refused. Each production run is logged (no keys) to
 * content-private/placement/import-log.txt.
 *
 * Safety (both modes):
 * - Reads database settings ONLY from .env.development.local (never .env.local,
 *   which holds production settings) and refuses unless the host equals
 *   PLACEMENT_IMPORT_ALLOWED_HOST. The production host is always refused.
 * - Validates every file and every image first. Any error: nothing is written.
 * - Insert-only. Images are uploaded under their own SHA-256 (never replaced);
 *   questions and keys go in one database transaction (placement_import).
 *   Nothing is updated or deleted; stored questions missing from a file are listed.
 * - Sample files can be validated and dry-run, never applied.
 * - Needs the branch's secret key, so only the owner/reviewer can run it.
 */
import { appendFileSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { basename, dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { courseContent } from "../../src/content/course.ts";
import { sniffImageType } from "../../src/lib/attempts/logic.ts";
import {
  MAX_IMAGE_BYTES,
  PRODUCTION_ENV_FILE,
  checkImportTarget,
  checkProductionTarget,
  productionConfirmed,
  imageStoragePath,
  imagesOf,
  planImport,
  sha256,
  toImportRows,
  validateChapterFile,
  type ExistingVersion,
  type ImportRow,
} from "../../src/lib/placement/format.ts";

const ENV_FILE = ".env.development.local";
const IMPORT_LOG = "content-private/placement/import-log.txt";

/** Production runs are logged locally (date, target URL, files, counts) — never keys. */
function logProduction(line: string) {
  try {
    mkdirSync("content-private/placement", { recursive: true });
    appendFileSync(IMPORT_LOG, `${new Date().toISOString()} ${line}\n`);
  } catch {
    console.log("(Could not write the import log.)");
  }
}
const BUCKET = "placement-images";

type LocalImage = { path: string; bytes: Uint8Array; type: "image/jpeg" | "image/png" | "image/webp" };

function readEnvFile(path: string): Record<string, string> {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return {};
  }
  const env: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const allowSample = args.includes("--allow-sample");
  const production = args.includes("--target=production");
  const files = args.filter((arg) => !arg.startsWith("--"));
  const unknown = args.filter((arg) => arg.startsWith("--") && !["--apply", "--allow-sample", "--target=production"].includes(arg));
  if (unknown.length) return fail(`Unknown option(s): ${unknown.join(", ")}`);
  if (files.length === 0) return fail("Give one or more placement-chNN.json files.");
  if (production && allowSample) return fail("Refusing: sample files are never imported into production.");

  // 1. Target check, before anything else. Production only when asked for, from its own file.
  let host: string;
  let ref = "";
  let key: string | undefined;
  if (production) {
    const env = readEnvFile(PRODUCTION_ENV_FILE);
    const target = checkProductionTarget(env.NEXT_PUBLIC_SUPABASE_URL);
    if (!target.ok) return fail(target.message);
    key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) return fail(`No secret key in ${PRODUCTION_ENV_FILE}.`);
    if (apply && !process.stdin.isTTY) return fail("Refusing: a production import must be confirmed by typing at an interactive Terminal.");
    host = target.host;
    ref = target.ref;
    console.log(`Target: https://${host} (PRODUCTION)`);
    console.log(`${apply ? "APPLY (after the report and your typed confirmation)" : "DRY RUN"}\n`);
  } else {
    const env = readEnvFile(ENV_FILE);
    const target = checkImportTarget(env.NEXT_PUBLIC_SUPABASE_URL, env.PLACEMENT_IMPORT_ALLOWED_HOST);
    if (!target.ok) return fail(target.message);
    key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
    if (!key) return fail(`No branch secret key in ${ENV_FILE}.`);
    host = target.host;
    console.log(`${apply ? "APPLY" : "DRY RUN"} against ${target.host}\n`);
  }

  // 2. Validate every file and image.
  const chapters: { fileName: string; chapter: number; rows: ImportRow[] }[] = [];
  const images = new Map<string, LocalImage>(); // bucket path -> bytes
  let invalid = false;
  for (const path of files) {
    const fileName = basename(path);
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
      console.log(`✖ ${fileName}: cannot read JSON (${error instanceof Error ? error.message : error})`);
      invalid = true;
      continue;
    }
    const result = validateChapterFile(raw, fileName, courseContent.syllabusTopics);
    if (!result.ok) {
      console.log(`✖ ${fileName}: ${result.issues.length} problem(s)`);
      for (const issue of result.issues) console.log(`    ${issue.path}: ${issue.message}`);
      invalid = true;
      continue;
    }
    const file = result.file;
    if (file.sample && production) {
      console.log(`✖ ${fileName}: sample files are never imported into production.`);
      invalid = true;
      continue;
    }
    if (file.sample && !allowSample) {
      console.log(`✖ ${fileName}: this is a sample file. Use --allow-sample to check it (samples are never applied).`);
      invalid = true;
      continue;
    }
    if (file.sample && apply) {
      console.log(`✖ ${fileName}: sample files are never applied.`);
      invalid = true;
      continue;
    }

    // Images: must exist, be a real JPEG/PNG/WebP by their bytes, and be at most 2 MB.
    const resolved = new Map<string, string>();
    const imageProblems: string[] = [];
    const imageWarnings: string[] = [];
    for (const question of file.questions) {
      for (const image of imagesOf(question)) {
        if (resolved.has(image.file)) continue;
        const full = join(dirname(path), image.file);
        let bytes: Uint8Array;
        try {
          if (statSync(full).size > MAX_IMAGE_BYTES) {
            imageProblems.push(`${question.id}: ${image.file} is larger than 2 MB`);
            continue;
          }
          bytes = new Uint8Array(readFileSync(full));
        } catch {
          imageProblems.push(`${question.id}: ${image.file} was not found next to the chapter file`);
          continue;
        }
        // A case-insensitive disk (macOS) finds "lizard.JPG" for "lizard.jpg"; other systems would not.
        const onDisk = readdirSync(dirname(full));
        const base = basename(full);
        if (!onDisk.includes(base)) {
          const actual = onDisk.find((name) => name.toLowerCase() === base.toLowerCase());
          imageWarnings.push(`${question.id}: "${image.file}" is "${actual ?? "?"}" on disk (letter case differs). Rename the file or the reference so they match exactly.`);
        }
        const type = sniffImageType(bytes);
        if (!type) {
          imageProblems.push(`${question.id}: ${image.file} is not a JPEG, PNG or WebP image`);
          continue;
        }
        const storagePath = imageStoragePath(file.chapter, sha256(bytes), type);
        resolved.set(image.file, storagePath);
        images.set(storagePath, { path: storagePath, bytes, type });
      }
    }
    if (imageProblems.length) {
      console.log(`✖ ${fileName}: ${imageProblems.length} image problem(s)`);
      for (const problem of imageProblems) console.log(`    ${problem}`);
      invalid = true;
      continue;
    }
    chapters.push({ fileName, chapter: file.chapter, rows: toImportRows(file, (name) => resolved.get(name)!) });
    console.log(`✔ ${fileName}: valid, chapter ${file.chapter}, ${file.questions.length} question(s), ${resolved.size} image(s)`);
    for (const warning of imageWarnings) console.log(`  ⚠ ${warning}`);
  }
  if (new Set(chapters.map((entry) => entry.chapter)).size !== chapters.length) {
    console.log("✖ The same chapter appears in more than one file.");
    invalid = true;
  }
  if (invalid) return fail("\nNothing was written: fix the problems above and run again.");

  // 3. Compare with what is stored (read-only).
  const db = createClient(`https://${host}`, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const toInsert: ImportRow[] = [];
  let planErrors = false;
  for (const { fileName, chapter, rows } of chapters) {
    const stored = await db
      .from("placement_questions")
      .select("question_id, version, chapter, type, content_hash")
      .or(`chapter.eq.${chapter},question_id.in.(${rows.map((row) => row.question_id).join(",")})`);
    if (stored.error) {
      return fail(/placement_questions|PGRST205|42P01/.test(`${stored.error.code} ${stored.error.message}`)
        ? "The placement tables are missing on this database. Apply supabase/migrations/0008_placement_test.sql on the branch first."
        : `Could not read stored questions: ${stored.error.message}`);
    }
    const plan = planImport(rows, stored.data as ExistingVersion[], chapter);
    console.log(`\n${fileName}`);
    for (const entry of plan.entries) {
      const detail =
        entry.status === "new" ? "new" :
        entry.status === "new-version" ? `new version (stored: v${entry.from})` :
        entry.status === "unchanged" ? "unchanged (skipped)" : `ERROR: ${entry.message}`;
      console.log(`  ${entry.id} v${entry.version}: ${detail}`);
    }
    if (plan.notInFile.length) console.log(`  Stored but not in this file (kept, never deleted): ${plan.notInFile.join(", ")}`);
    if (plan.hasErrors) planErrors = true;
    const wanted = new Set(plan.entries.filter((entry) => entry.status === "new" || entry.status === "new-version").map((entry) => `${entry.id}@${entry.version}`));
    toInsert.push(...rows.filter((row) => wanted.has(`${row.question_id}@${row.version}`)));
  }
  if (planErrors) return fail("\nNothing was written: fix the errors above and run again.");
  const neededImages = [...new Set(toInsert.flatMap((row) => [row.image?.path, ...(row.options ?? []).map((option) => option.image?.path)]).filter((path): path is string => Boolean(path)))];
  console.log(`\nSummary: ${toInsert.length} question version(s) to add, ${neededImages.length} image(s) to upload if not already stored.`);

  // 4. Write, only with --apply.
  if (!apply) {
    console.log("Dry run only. Nothing was written. Add --apply to write.");
    if (production) logProduction(`DRY RUN https://${host} files=${files.map((file) => basename(file)).join(",")} to-add=${toInsert.length}`);
    return;
  }
  if (toInsert.length === 0) {
    console.log("Nothing to write.");
    return;
  }
  if (production) {
    // Typed confirmation at an interactive Terminal; never a flag.
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const typed = await prompt.question(`\nThis will add ${toInsert.length} question version(s) to PRODUCTION (https://${host}).\nType the project ref to confirm (anything else cancels): `);
    prompt.close();
    if (!productionConfirmed(typed, ref)) {
      logProduction(`CANCELLED https://${host} files=${files.map((file) => basename(file)).join(",")}`);
      return fail("Cancelled. Nothing was written.");
    }
  }
  for (const path of neededImages) {
    const image = images.get(path)!;
    const uploaded = await db.storage.from(BUCKET).upload(path, image.bytes, { contentType: image.type, upsert: false });
    // Same name = same bytes (the name is the SHA-256), so "already exists" is fine.
    if (uploaded.error && !/exists|duplicate/i.test(uploaded.error.message)) {
      return fail(`Image upload failed (${path}): ${uploaded.error.message}. No questions were written.`);
    }
  }
  const result = await db.rpc("placement_import", { payload: { questions: toInsert } });
  if (result.error) {
    if (production) logProduction(`REFUSED https://${host} ${result.error.message}`);
    return fail(`Import refused by the database; no questions were written: ${result.error.message}`);
  }
  console.log(`Written: ${JSON.stringify(result.data)}`);
  if (production) logProduction(`APPLIED https://${host} files=${files.map((file) => basename(file)).join(",")} result=${JSON.stringify(result.data)}`);
}

function fail(message: string) {
  console.error(message);
  process.exitCode = 1;
}

await main();
