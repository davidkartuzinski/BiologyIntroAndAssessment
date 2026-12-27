import "server-only";

import { loadGlossary } from "@/lib/glossary/store";
import { MAX_BODY_BYTES, parseJsonText, type LessonIssue } from "@/lib/lessons/format";
import { findApiKey, getDraft, LessonStoreError, LessonsNotReadyError, listDrafts, submitDraft, type DraftKind } from "@/lib/lessons/store";

const reply = (status: number, body: unknown) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const problem = (status: number, error: string, issues: LessonIssue[] = []) => reply(status, { ok: false, error, issues });

type Key = { id: string; subjects: string[] };

/** Every /api/v1 route runs through here: the key check first, then one error shape. */
export async function withApiKey(request: Request, handle: (key: Key) => Promise<Response>): Promise<Response> {
  try {
    const key = await findApiKey(request.headers.get("authorization"));
    if (!key) return problem(401, "Send a valid lesson API key as: Authorization: Bearer lesson_...");
    return await handle(key);
  } catch (error) {
    if (error instanceof LessonsNotReadyError) return problem(503, error.message);
    if (error instanceof LessonStoreError) return problem(500, error.message);
    console.error("[lesson api] unexpected error", error);
    return problem(500, "Something went wrong. Nothing was changed.");
  }
}

/** Stops reading as soon as the body is too large. Null means it was. */
async function readBody(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function postDraft(kind: DraftKind, request: Request) {
  return withApiKey(request, async (key) => {
    const mode = new URL(request.url).searchParams.get("mode") ?? "save";
    if (mode !== "save" && mode !== "check") return problem(400, 'mode must be "check" or "save"');
    const body = await readBody(request);
    if (body === null) return problem(413, `The file is larger than ${MAX_BODY_BYTES / 1024} KB`);
    const json = parseJsonText(body);
    if (!json.ok) return problem(400, "The body is not valid JSON", json.issues);
    const result = await submitDraft(kind, json.value, { apiKeyId: key.id, subjects: key.subjects }, mode === "check");
    switch (result.status) {
      case "invalid":
        return problem(422, "The file has problems. Fix each issue and send it again.", result.issues);
      case "conflict":
        return problem(409, "This version is already saved with different content.", result.issues);
      case "forbidden":
        return problem(403, "This key is not allowed to add to that subject.", result.issues);
      default:
        return reply(result.status === "saved" ? 201 : 200, { ok: true, status: result.status, draft: result.draft });
    }
  });
}

/** Lists drafts, or returns one in full when ?subject= and ?id= are given. */
export function getDrafts(kind: DraftKind, request: Request) {
  return withApiKey(request, async (key) => {
    const params = new URL(request.url).searchParams;
    const subject = params.get("subject");
    const id = params.get("id");
    if (subject && !key.subjects.includes(subject)) return problem(403, "This key is not allowed to read that subject.");
    if (id) {
      if (!subject) return problem(400, "Give subject as well as id");
      const draft = await getDraft(kind, subject, id);
      return draft ? reply(200, { ok: true, draft }) : problem(404, "No draft has that subject and id");
    }
    const drafts = await listDrafts(subject ? [subject] : key.subjects);
    return reply(200, { ok: true, drafts: drafts.filter((draft) => draft.kind === kind) });
  });
}

/** Every word of a subject with its meanings, so that a new lesson can use the same ones. */
export function getGlossaryWords(request: Request) {
  return withApiKey(request, async (key) => {
    const subject = new URL(request.url).searchParams.get("subject");
    if (!subject) return problem(400, "Give a subject, such as ?subject=biology");
    if (!key.subjects.includes(subject)) return problem(403, "This key is not allowed to read that subject.");
    const { entries } = await loadGlossary();
    const words = entries.filter((entry) => entry.active && entry.subject === subject);
    return reply(200, { ok: true, words: words.map((entry) => ({ term: entry.term, otherForms: entry.aliases, meanings: [entry.definition, ...entry.otherMeanings.map((meaning) => meaning.definition)] })) });
  });
}
