/**
 * Placement Test chapter files (placement-chNN.json, format placement-chapter/v2):
 * format, validation, and the split into question rows and private answer keys.
 *
 * Pure: no file, network or server-only imports, so the importer script and
 * the tests use it directly. Relative .ts imports keep it runnable by plain node.
 */
import { createHash } from "node:crypto";
import { z } from "zod";

export const FORMAT = "placement-chapter/v2";
export const DONT_KNOW = "dont-know";
export const MAX_PROMPT = 4000;
export const MAX_OPTION = 500;
export const MAX_PRIVATE = 4000;
export const MAX_ALT = 300;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export const TIERS = ["core", "supplement"] as const;
export const QUESTION_TYPES = ["definition", "multiple_choice", "written", "first_principles", "imagine_use"] as const;
export const SKILLS = ["recall", "understanding", "application", "reasoning", "data_handling", "practical", "vocabulary"] as const;

export type Tier = (typeof TIERS)[number];
export type QuestionType = (typeof QUESTION_TYPES)[number];
export type Skill = (typeof SKILLS)[number];

/** Field names that belong only inside "private". Found anywhere else, the file is refused. */
export const PRIVATE_FIELD_NAMES = [
  "private",
  "correct_option",
  "correctOption",
  "correctOptionId",
  "correct",
  "is_correct",
  "isCorrect",
  "answer",
  "answer_key",
  "model_answer",
  "modelAnswer",
  "key_points",
  "keyPoints",
  "misconceptions",
  "descriptors",
  "teaching_note",
  "teachingNote",
];

const text = (max: number) => z.string().trim().min(1, "must not be empty").max(max, `must be at most ${max} characters`);

const creditSchema = z.union([
  z.strictObject({ original: z.literal(true) }),
  z.strictObject({
    title: text(200),
    author: text(200).optional(),
    source_url: z.url().refine((value) => value.startsWith("https://"), "source_url must start with https://"),
    licence: text(200),
  }),
]);

const imageSchema = z.strictObject({
  /** Path relative to the chapter file, e.g. "images/ch07/plate.jpg". */
  file: z
    .string()
    .regex(/^[A-Za-z0-9_\-./]+\.(jpe?g|png|webp)$/i, "image files must be .jpg, .jpeg, .png or .webp with a simple name")
    .refine((value) => !value.split("/").includes("..") && !value.startsWith("/"), "image paths must stay inside the chapter folder"),
  alt: text(MAX_ALT),
  credit: creditSchema.optional(),
});

const descriptorsSchema = z.strictObject({
  clear: text(MAX_PRIVATE),
  developing: text(MAX_PRIVATE),
  revisit: text(MAX_PRIVATE),
});

const privateBase = {
  model_answer: text(MAX_PRIVATE),
  key_points: z.array(text(MAX_PRIVATE)).min(1, "needs at least one key point").max(20),
  misconceptions: z.array(text(MAX_PRIVATE)).max(20).default([]),
  descriptors: descriptorsSchema,
  teaching_note: text(MAX_PRIVATE),
};

const optionSchema = z
  .strictObject({
    id: z.string().regex(/^[a-f]$/, "option ids are single letters a to f"),
    text: text(MAX_OPTION).optional(),
    image: imageSchema.optional(),
  })
  .refine((option) => option.text || option.image, "each option needs text, an image, or both");

const partSchema = z.strictObject({
  id: z.string().regex(/^[a-z]$/, "part ids are single lowercase letters"),
  label: z.string().trim().min(1).max(4),
  prompt: text(MAX_PROMPT),
});

const questionId = z.string().regex(/^pt-ch(0[1-9]|1[0-9]|2[01])-q[0-9]{2}$/, 'ids look like "pt-ch07-q01"');

const common = {
  id: questionId,
  version: z.number().int().positive(),
  tier: z.enum(TIERS),
  first_principles: z.boolean(),
  skill: z.enum(SKILLS),
  syllabus_ref: z.string().regex(/^[0-9]{1,2}(\.[0-9]+){1,3}$/, 'syllabus_ref looks like "7.2" or "7.2.3"'),
  prompt: text(MAX_PROMPT),
  image: imageSchema.optional(),
  allow_dont_know: z.boolean().default(true),
};

const multipleChoiceSchema = z.strictObject({
  ...common,
  type: z.literal("multiple_choice"),
  options: z.array(optionSchema).min(2, "needs at least 2 options").max(6, "allows at most 6 options"),
  private: z.strictObject({ ...privateBase, correct_option: z.string().regex(/^[a-f]$/) }),
});

const answeredInWordsSchema = z.strictObject({
  ...common,
  type: z.enum(["definition", "written", "first_principles", "imagine_use"]),
  parts: z.array(partSchema).max(10).default([]),
  private: z.strictObject(privateBase),
});

export const chapterFileSchema = z.strictObject({
  $schema: z.string().optional(),
  format: z.literal(FORMAT),
  chapter: z.number().int().min(1).max(21),
  title: text(200),
  /** Sample files can be validated and dry-run, never applied. */
  sample: z.boolean().default(false),
  questions: z
    .array(z.discriminatedUnion("type", [multipleChoiceSchema, answeredInWordsSchema]))
    .min(1)
    .max(99),
});

export type ChapterFile = z.infer<typeof chapterFileSchema>;
export type PlacementQuestion = ChapterFile["questions"][number];
export type ImageRef = z.infer<typeof imageSchema>;
export type Credit = z.infer<typeof creditSchema>;
export type ValidationIssue = { path: string; message: string };
export type SyllabusTopic = { number: number; title: string };

const pad = (n: number) => String(n).padStart(2, "0");

/** Looks for private field names outside "private" before the schema runs, for a clear message. */
function findMisplacedPrivate(value: unknown, path: string, issues: ValidationIssue[], insidePrivate = false) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => findMisplacedPrivate(item, `${path}[${index}]`, issues, insidePrivate));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const isQuestionPrivate = key === "private" && /^questions\[\d+\]$/.test(path);
    if (!insidePrivate && !isQuestionPrivate && PRIVATE_FIELD_NAMES.includes(key)) {
      issues.push({ path: `${path ? `${path}.` : ""}${key}`, message: `"${key}" is private and must be inside the question's "private" object` });
    }
    findMisplacedPrivate(child, `${path ? `${path}.` : ""}${key}`, issues, insidePrivate || isQuestionPrivate);
  }
}

/** Every image a question uses: the question image and option images. */
export function imagesOf(question: PlacementQuestion): ImageRef[] {
  const optionImages = question.type === "multiple_choice" ? question.options.flatMap((option) => (option.image ? [option.image] : [])) : [];
  return [...(question.image ? [question.image] : []), ...optionImages];
}

/**
 * Validates one chapter file. fileName must be placement-chNN.json (or
 * placement-chNN.sample.json for samples); topics are the course's 21
 * syllabus topics, which fix each chapter's title. Image files are checked
 * separately by the importer (they need the file system).
 */
export function validateChapterFile(raw: unknown, fileName: string, topics: SyllabusTopic[]): { ok: true; file: ChapterFile } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  findMisplacedPrivate(raw, "", issues);
  const parsed = chapterFileSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      issues.push({ path: issue.path.map((part) => (typeof part === "number" ? `[${part}]` : `.${String(part)}`)).join("").replace(/^\./, "") || "(file)", message: issue.message });
    }
    return { ok: false, issues };
  }
  const file = parsed.data;

  const name = /^placement-ch(\d{2})(\.sample)?\.json$/.exec(fileName);
  if (!name) issues.push({ path: "(file name)", message: `must be placement-chNN.json; got "${fileName}"` });
  else {
    if (Number(name[1]) !== file.chapter) issues.push({ path: "chapter", message: `is ${file.chapter} but the file name says chapter ${Number(name[1])}` });
    if (Boolean(name[2]) !== file.sample) issues.push({ path: "sample", message: name[2] ? 'a .sample.json file must set "sample": true' : 'only a .sample.json file may set "sample": true' });
  }

  const topic = topics.find((candidate) => candidate.number === file.chapter);
  if (!topic) issues.push({ path: "chapter", message: `${file.chapter} is not a syllabus topic` });
  else if (topic.title !== file.title) issues.push({ path: "title", message: `must be "${topic.title}" for chapter ${file.chapter}` });

  const seen = new Set<string>();
  file.questions.forEach((question, index) => {
    const at = `questions[${index}]`;
    const expected = `pt-ch${pad(file.chapter)}-q${pad(index + 1)}`;
    if (question.id !== expected) issues.push({ path: `${at}.id`, message: `must be "${expected}" (chapter ${file.chapter}, question ${index + 1}, in order)` });
    if (seen.has(question.id)) issues.push({ path: `${at}.id`, message: `"${question.id}" is used more than once` });
    seen.add(question.id);
    if (Number(question.syllabus_ref.split(".")[0]) !== file.chapter) issues.push({ path: `${at}.syllabus_ref`, message: `"${question.syllabus_ref}" must start with chapter ${file.chapter}` });
    if (question.type === "first_principles" && !question.first_principles) issues.push({ path: `${at}.first_principles`, message: 'must be true when type is "first_principles"' });

    if (question.type === "multiple_choice") {
      const ids = question.options.map((option) => option.id);
      if (new Set(ids).size !== ids.length) issues.push({ path: `${at}.options`, message: "option ids must be unique" });
      const texts = question.options.flatMap((option) => (option.text ? [option.text.toLowerCase()] : []));
      if (new Set(texts).size !== texts.length) issues.push({ path: `${at}.options`, message: "two options have the same text" });
      if (texts.some((value) => /^i\s*don['’]?t\s*know\.?$/i.test(value))) issues.push({ path: `${at}.options`, message: 'do not add "I don\'t know" yourself; it is added when allow_dont_know is true' });
      if (!ids.includes(question.private.correct_option)) issues.push({ path: `${at}.private.correct_option`, message: `"${question.private.correct_option}" is not one of the options (${ids.join(", ")})` });
    } else {
      const ids = question.parts.map((part) => part.id);
      if (new Set(ids).size !== ids.length) issues.push({ path: `${at}.parts`, message: "part ids must be unique" });
    }
  });

  return issues.length ? { ok: false, issues } : { ok: true, file };
}

/** Same input in, same text out: keys sorted at every level. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** A stored image: the bucket path is named by the file's own SHA-256, so its content is part of the question's hash. */
export type StoredImage = { path: string; alt: string; credit: Credit | null };

/** Bucket path for an image's bytes: chNN/<sha256>.<ext>. */
export function imageStoragePath(chapter: number, bytesSha256: string, type: "image/jpeg" | "image/png" | "image/webp") {
  const ext = type === "image/jpeg" ? "jpg" : type === "image/png" ? "png" : "webp";
  return `ch${pad(chapter)}/${bytesSha256}.${ext}`;
}

/** One row for the import function: question fields, with the private key kept separate. */
export type ImportRow = {
  question_id: string;
  version: number;
  chapter: number;
  position: number;
  tier: Tier;
  skill: Skill;
  first_principles: boolean;
  syllabus_ref: string;
  type: QuestionType;
  prompt: string;
  image: StoredImage | null;
  options: { id: string; text: string | null; image: StoredImage | null }[] | null;
  parts: { id: string; label: string; prompt: string }[];
  allow_dont_know: boolean;
  content_hash: string;
  key: {
    correct_option: string | null;
    model_answer: string;
    key_points: string[];
    misconceptions: string[];
    descriptors: { clear: string; developing: string; revisit: string };
    teaching_note: string;
  };
};

/**
 * Builds import rows. resolveImage maps an image's file name (relative to the
 * chapter file) to its bucket path; the importer reads and checks the file.
 */
export function toImportRows(file: ChapterFile, resolveImage: (fileName: string) => string): ImportRow[] {
  const stored = (image: ImageRef | undefined): StoredImage | null =>
    image ? { path: resolveImage(image.file), alt: image.alt, credit: image.credit ?? null } : null;
  return file.questions.map((question, index) => {
    const row: Omit<ImportRow, "content_hash"> = {
      question_id: question.id,
      version: question.version,
      chapter: file.chapter,
      position: index + 1,
      tier: question.tier,
      skill: question.skill,
      first_principles: question.first_principles,
      syllabus_ref: question.syllabus_ref,
      type: question.type,
      prompt: question.prompt,
      image: stored(question.image),
      options: question.type === "multiple_choice" ? question.options.map((option) => ({ id: option.id, text: option.text ?? null, image: stored(option.image) })) : null,
      parts: question.type === "multiple_choice" ? [] : question.parts,
      allow_dont_know: question.allow_dont_know,
      key: {
        correct_option: question.type === "multiple_choice" ? question.private.correct_option : null,
        model_answer: question.private.model_answer,
        key_points: question.private.key_points,
        misconceptions: question.private.misconceptions,
        descriptors: question.private.descriptors,
        teaching_note: question.private.teaching_note,
      },
    };
    // The hash covers everything stored, including the key, credits and (through the path) image bytes.
    return { ...row, content_hash: sha256(canonical(row)) };
  });
}

export type ExistingVersion = { question_id: string; version: number; chapter: number; type: string; content_hash: string };
export type PlanEntry =
  | { status: "new"; id: string; version: number }
  | { status: "new-version"; id: string; version: number; from: number }
  | { status: "unchanged"; id: string; version: number }
  | { status: "error"; id: string; version: number; message: string };

/**
 * What an import would do, given what is already stored. Mirrors the checks
 * in the placement_import database function, which re-checks them on apply.
 * Nothing is ever deleted: stored questions missing from the file are only listed.
 */
export function planImport(rows: ImportRow[], existing: ExistingVersion[], chapter: number) {
  const entries: PlanEntry[] = rows.map((row) => {
    const versions = existing.filter((stored) => stored.question_id === row.question_id).sort((a, b) => b.version - a.version);
    const same = versions.find((stored) => stored.version === row.version);
    if (same) {
      return same.content_hash === row.content_hash
        ? { status: "unchanged", id: row.question_id, version: row.version }
        : { status: "error", id: row.question_id, version: row.version, message: `version ${row.version} is already stored with different content; increase "version"` };
    }
    const latest = versions[0];
    if (!latest) return { status: "new", id: row.question_id, version: row.version };
    if (latest.version > row.version) return { status: "error", id: row.question_id, version: row.version, message: `already at version ${latest.version}; versions only increase` };
    if (latest.chapter !== row.chapter || latest.type !== row.type) return { status: "error", id: row.question_id, version: row.version, message: "cannot change chapter or type; use a new id" };
    return { status: "new-version", id: row.question_id, version: row.version, from: latest.version };
  });
  const inFile = new Set(rows.map((row) => row.question_id));
  const notInFile = [...new Set(existing.filter((stored) => stored.chapter === chapter && !inFile.has(stored.question_id)).map((stored) => stored.question_id))].sort();
  return { entries, notInFile, hasErrors: entries.some((entry) => entry.status === "error") };
}

/** The importer may only write to an explicitly allowed database host, and never to production. */
export const PRODUCTION_HOSTS = ["oupvhcgrklbedjixxjwv.supabase.co"];

/** Production mode reads ONLY this git-ignored file (URL and secret key), never .env.local or the environment. */
export const PRODUCTION_ENV_FILE = ".env.production-import.local";

/**
 * Production mode (opt-in with --target=production): the URL must be the
 * known production project, and nothing else. Returns the project ref the
 * owner must type to confirm.
 */
export function checkProductionTarget(url: string | undefined): { ok: true; host: string; ref: string } | { ok: false; message: string } {
  let host: string;
  try {
    host = new URL(url ?? "").host;
  } catch {
    return { ok: false, message: `NEXT_PUBLIC_SUPABASE_URL is missing or not a URL in ${PRODUCTION_ENV_FILE}.` };
  }
  if (!PRODUCTION_HOSTS.includes(host)) return { ok: false, message: `Refusing: ${host} is not the production project. Production mode only imports into production; use branch mode for anything else.` };
  return { ok: true, host, ref: host.split(".")[0] };
}

/** The typed confirmation must be exactly the project ref (surrounding spaces ignored). */
export function productionConfirmed(typed: string | null | undefined, ref: string) {
  return typeof typed === "string" && typed.trim() === ref;
}

export function checkImportTarget(url: string | undefined, allowedHost: string | undefined): { ok: true; host: string } | { ok: false; message: string } {
  let host: string;
  try {
    host = new URL(url ?? "").host;
  } catch {
    return { ok: false, message: "NEXT_PUBLIC_SUPABASE_URL is missing or not a URL in .env.development.local." };
  }
  if (PRODUCTION_HOSTS.includes(host)) return { ok: false, message: `Refusing: ${host} is the production database. The importer only runs against the placement-test-dev branch.` };
  if (!allowedHost) return { ok: false, message: "Refusing: set PLACEMENT_IMPORT_ALLOWED_HOST in .env.development.local to the branch host." };
  if (host !== allowedHost) return { ok: false, message: `Refusing: database host ${host} does not match PLACEMENT_IMPORT_ALLOWED_HOST (${allowedHost}).` };
  return { ok: true, host };
}
