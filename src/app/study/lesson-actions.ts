"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { addWords, GlossaryError } from "@/lib/glossary/store";
import { checkLesson, checkLessonPlan, LESSON_FORMAT, LESSON_PLAN_FORMAT, MAX_BODY_BYTES, parseJsonText, type LessonIssue } from "@/lib/lessons/format";
import { hideLesson, publishLesson } from "@/lib/lessons/published";
import { lessonWords } from "@/lib/lessons/words";
import { subjectName } from "@/lib/subjects/rules.ts";
import { createApiKey, LessonsNotReadyError, LessonStoreError, revokeApiKey, submitDraft, type DraftKind } from "@/lib/lessons/store";

export type ImportResult = { ok: boolean; message: string; issues: LessonIssue[]; href?: string };
export type KeyResult = { ok: true; key?: string; message: string } | { ok: false; message: string };

async function reviewerId() {
  const viewer = await getViewer();
  if (!viewer.administrator) throw new LessonStoreError("Only an administrator can add lessons.");
  return viewer.userId;
}

function message(error: unknown) {
  if (error instanceof LessonStoreError) return error.message;
  console.error("[lesson action] unexpected error", error);
  return "Something went wrong. Nothing was changed.";
}

export async function importLessonAction(input: { text: string; save: boolean }): Promise<ImportResult> {
  try {
    const userId = await reviewerId();
    const text = String(input.text ?? "");
    if (Buffer.byteLength(text) > MAX_BODY_BYTES) return { ok: false, message: `The file is larger than ${MAX_BODY_BYTES / 1024} KB.`, issues: [] };
    const json = parseJsonText(text);
    if (!json.ok) return { ok: false, message: "The file could not be read.", issues: json.issues };
    const format = json.value && typeof json.value === "object" && "format" in json.value ? json.value.format : undefined;
    if (format !== LESSON_FORMAT && format !== LESSON_PLAN_FORMAT) {
      return { ok: false, message: "The file does not say what it is.", issues: [{ path: "format", message: `must be "${LESSON_FORMAT}" or "${LESSON_PLAN_FORMAT}"` }] };
    }
    const kind: DraftKind = format === LESSON_FORMAT ? "lesson" : "lesson-plan";
    try {
      const result = await submitDraft(kind, json.value, { userId }, input.save !== true);
      if ("issues" in result) return { ok: false, message: result.status === "conflict" ? "That version is already saved." : "The file has problems to fix.", issues: result.issues };
      if (result.status === "saved") refresh();
      const { subject, id, version } = result.draft;
      const words = { checked: "No problems found. It is ready to save.", saved: `Saved as a draft, version ${version}.`, unchanged: `Version ${version} is already saved, with the same content.` };
      return { ok: true, message: words[result.status], issues: [], href: result.status === "checked" ? undefined : `/study/review/lessons/${kind}/${subject}/${id}` };
    } catch (error) {
      // Without the database a file can still be checked against the format.
      if (!(error instanceof LessonsNotReadyError) || input.save === true) throw error;
      const checked = kind === "lesson" ? checkLesson(json.value) : checkLessonPlan(json.value);
      return checked.ok ? { ok: true, message: "The format is right. It was not compared with saved drafts.", issues: [] } : { ok: false, message: "The file has problems to fix.", issues: checked.issues };
    }
  } catch (error) {
    return { ok: false, message: message(error), issues: [] };
  }
}

export type PublishResult = { ok: boolean; message: string };

const listed = (words: string[]) => words.map((word) => `“${word}”`).join(", ");

/** The lesson is already published here, so a problem with the glossary is told and does not undo that. */
async function wordsNote(userId: string, lesson: Parameters<typeof lessonWords>[0] & { subject: string; id: string }): Promise<string> {
  try {
    const { added, changed, refused } = await addWords(userId, lesson, lessonWords(lesson));
    return [added.length > 0 ? ` Added to the glossary: ${listed(added)}.` : "", changed.length > 0 ? ` New meanings in the glossary for: ${listed(changed)}.` : "", refused.length > 0 ? ` Not added, because the word or its meaning is too long: ${listed(refused)}.` : ""].join("");
  } catch (error) {
    if (error instanceof GlossaryError) return ` ${error.message}`;
    console.error("[lesson action] glossary failed", error);
    return " The words could not be added to the glossary.";
  }
}

/** Shows the version the Administrator is looking at to students, or hides the lesson again. */
export async function publishLessonAction(input: { subject: string; id: string; version: number; visible: boolean }): Promise<PublishResult> {
  try {
    const userId = await reviewerId();
    const [subject, id] = [String(input.subject), String(input.id)];
    let note = "";
    if (input.visible === true) note = await wordsNote(userId, await publishLesson(userId, subject, id, Number(input.version)));
    else await hideLesson(userId, subject, id);
    refresh();
    return { ok: true, message: input.visible === true ? `${subjectName(subject)} students can now read this version.${note}` : "The lesson is hidden from students." };
  } catch (error) {
    return { ok: false, message: message(error) };
  }
}

export async function createLessonKeyAction(input: { name: string; subjects: string }): Promise<KeyResult> {
  try {
    const userId = await reviewerId();
    const name = String(input.name ?? "").trim();
    const subjects = [...new Set(String(input.subjects ?? "").toLowerCase().split(",").map((subject) => subject.trim()).filter(Boolean))];
    if (!name || name.length > 80) return { ok: false, message: "Give the key a name of up to 80 characters." };
    if (subjects.length === 0 || subjects.length > 20 || subjects.some((subject) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(subject))) {
      return { ok: false, message: "List the subjects as IDs separated by commas, such as biology, mathematics." };
    }
    const key = await createApiKey(userId, name, subjects);
    refresh();
    return { ok: true, key, message: "Copy this key now. It cannot be shown again." };
  } catch (error) {
    return { ok: false, message: message(error) };
  }
}

export async function revokeLessonKeyAction(id: string): Promise<KeyResult> {
  try {
    await reviewerId();
    await revokeApiKey(String(id));
    refresh();
    return { ok: true, message: "The key is off." };
  } catch (error) {
    return { ok: false, message: message(error) };
  }
}
