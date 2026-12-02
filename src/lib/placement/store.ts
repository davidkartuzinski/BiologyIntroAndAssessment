import "server-only";

import type { Viewer } from "@/lib/auth/viewer";
import { StoreError, attemptForReviewer, reviewableLearners } from "@/lib/attempts/store";
import type { QuestionType, Skill, Tier } from "@/lib/placement/format";
import { isChapterReleased, isChapterSubmitted, isPlacementQuestionId, lastReopenedAt, visibleChapters, type LearnerQuestion, type ReviewerQuestion, type StoredImage, type VisibilityEvent } from "@/lib/placement/logic";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";

/**
 * Placement Test data access (no answer keys here — see answer-keys.ts).
 * Learner reads select only learner-visible columns; tier, skill,
 * first_principles and syllabus_ref are selected for the reviewer only.
 * Every function checks the verified viewer, because the service-role client
 * bypasses RLS.
 */

export const IMAGE_BUCKET = "placement-images";
const IMAGE_LINK_SECONDS = 60 * 60;

const LEARNER_COLUMNS = "question_id, version, chapter, position, type, prompt, image, options, parts, allow_dont_know";
const REVIEWER_COLUMNS = `${LEARNER_COLUMNS}, tier, skill, first_principles, syllabus_ref`;

function db() {
  if (!isSupabaseConfigured()) throw new StoreError("Saving is not connected yet.");
  return createServiceClient();
}

/** True when migration 0008 has not been applied yet. */
export function placementMissing(error: { code?: string; message: string } | null) {
  return Boolean(error && (error.code === "42P01" || error.code === "PGRST205" || /placement_/.test(error.message)));
}

function failed(what: string, error: { message: string }): never {
  console.error(`[placement] ${what} failed: ${error.message}`);
  throw new StoreError(`Could not ${what}. Please try again.`);
}

type Row = {
  question_id: string; version: number; chapter: number; position: number; type: QuestionType; prompt: string;
  image: StoredImage | null; options: LearnerQuestion["options"]; parts: LearnerQuestion["parts"]; allow_dont_know: boolean;
  tier?: Tier; skill?: Skill; first_principles?: boolean; syllabus_ref?: string;
};

function latestVersions(rows: Row[]) {
  const map = new Map<string, Row>();
  for (const row of rows) if (!map.has(row.question_id) || map.get(row.question_id)!.version < row.version) map.set(row.question_id, row);
  return [...map.values()].sort((a, b) => a.chapter - b.chapter || a.position - b.position);
}

const toLearner = (row: Row): LearnerQuestion => ({
  id: row.question_id,
  version: row.version,
  chapter: row.chapter,
  position: row.position,
  type: row.type,
  prompt: row.prompt,
  image: row.image,
  options: row.options,
  parts: row.parts ?? [],
  allowDontKnow: row.allow_dont_know,
});

/** Latest version of every question, learner-visible fields only. Null if 0008 is not applied. */
export async function learnerQuestions(): Promise<LearnerQuestion[] | null> {
  const result = await db().from("placement_questions").select(LEARNER_COLUMNS);
  if (placementMissing(result.error)) return null;
  if (result.error) failed("load the placement questions", result.error);
  return latestVersions(result.data as Row[]).map(toLearner);
}

/** Latest version of every question with David's labels. Reviewer only. */
export async function reviewerQuestions(viewer: Viewer): Promise<ReviewerQuestion[] | null> {
  if (viewer.role !== "reviewer") throw new StoreError("Only the reviewer can see placement labels.");
  const result = await db().from("placement_questions").select(REVIEWER_COLUMNS);
  if (placementMissing(result.error)) return null;
  if (result.error) failed("load the placement questions", result.error);
  return latestVersions(result.data as Row[]).map((row) => ({
    ...toLearner(row),
    tier: row.tier!,
    skill: row.skill!,
    firstPrinciples: row.first_principles!,
    syllabusRef: row.syllabus_ref!,
  }));
}

/** One question (latest version), learner-visible fields only. */
export async function findPlacementQuestion(questionId: string): Promise<LearnerQuestion | null> {
  if (!/^pt-ch\d{2}-q\d{2}$/.test(questionId)) return null;
  const result = await db().from("placement_questions").select(LEARNER_COLUMNS).eq("question_id", questionId).order("version", { ascending: false }).limit(1);
  if (placementMissing(result.error)) return null;
  if (result.error) failed("load the question", result.error);
  const row = (result.data as Row[])[0];
  return row ? toLearner(row) : null;
}

async function assertAccess(viewer: Viewer, learnerId: string) {
  if (viewer.role === "learner" && viewer.userId === learnerId) return;
  if (viewer.role === "reviewer" && viewer.userId !== learnerId && (await reviewableLearners(viewer.userId)).includes(learnerId)) return;
  throw new StoreError("You do not have access to this learner's placement test.");
}

export type ChapterState = { submitted: boolean; released: boolean; reopenedAt: string | null };

/** Submission and release state for every chapter of one learner. */
export async function chapterStates(viewer: Viewer, learnerId: string): Promise<Map<number, ChapterState>> {
  await assertAccess(viewer, learnerId);
  const client = db();
  const [events, releases] = await Promise.all([
    client.from("placement_chapter_submissions").select("chapter, event, created_at").eq("clerk_user_id", learnerId),
    client.from("placement_chapter_releases").select("chapter, released, changed_at").eq("learner_clerk_user_id", learnerId),
  ]);
  if (placementMissing(events.error) || placementMissing(releases.error)) return new Map();
  if (events.error) failed("load chapter submissions", events.error);
  if (releases.error) failed("load result releases", releases.error);
  const states = new Map<number, ChapterState>();
  for (let chapter = 1; chapter <= 21; chapter += 1) {
    const ownEvents = (events.data as { chapter: number; event: "submitted" | "reopened"; created_at: string }[]).filter((row) => row.chapter === chapter).map((row) => ({ event: row.event, createdAt: row.created_at }));
    const ownReleases = (releases.data as { chapter: number; released: boolean; changed_at: string }[]).filter((row) => row.chapter === chapter).map((row) => ({ released: row.released, changedAt: row.changed_at }));
    states.set(chapter, { submitted: isChapterSubmitted(ownEvents), released: isChapterReleased(ownReleases), reopenedAt: lastReopenedAt(ownEvents) });
  }
  return states;
}

/** "Submit chapter" (learner, own chapter) or "Reopen" (her assigned reviewer). The database re-checks the actor. */
export async function addChapterEvent(viewer: Viewer, learnerId: string, chapter: number, event: "submitted" | "reopened") {
  await assertAccess(viewer, learnerId);
  if (event === "submitted" && viewer.role !== "learner") throw new StoreError("Only the learner can submit her chapter.");
  if (event === "reopened" && viewer.role !== "reviewer") throw new StoreError("Only the reviewer can reopen a chapter.");
  const result = await db().from("placement_chapter_submissions").insert({ clerk_user_id: learnerId, chapter, event, actor_clerk_user_id: viewer.userId });
  if (result.error) failed(event === "submitted" ? "submit the chapter" : "reopen the chapter", result.error);
}

/**
 * Chapters this learner may see (0010). Hidden by default: no row, or 0010
 * not applied yet, means no chapter is visible to her.
 */
export async function learnerVisibleChapters(viewer: Viewer, learnerId: string): Promise<Set<number>> {
  await assertAccess(viewer, learnerId);
  const result = await db().from("placement_chapter_visibility").select("chapter, visible, changed_at").eq("learner_clerk_user_id", learnerId);
  if (placementMissing(result.error)) return new Set();
  if (result.error) failed("load chapter visibility", result.error);
  return visibleChapters((result.data as { chapter: number; visible: boolean; changed_at: string }[]).map((row) => ({ chapter: row.chapter, visible: row.visible, changedAt: row.changed_at })));
}

/** Shows or hides a chapter for one learner. Reviewer only; adds a history row (never edits). */
export async function setChapterVisibility(viewer: Viewer, learnerId: string, chapter: number, visible: boolean) {
  if (viewer.role !== "reviewer") throw new StoreError("Only the reviewer can show or hide chapters.");
  await assertAccess(viewer, learnerId);
  const result = await db().from("placement_chapter_visibility").insert({ learner_clerk_user_id: learnerId, chapter, visible, changed_by: viewer.userId });
  if (placementMissing(result.error)) throw new StoreError("Showing chapters needs database migration 0010 on this database.");
  if (result.error) failed(visible ? "show the chapter" : "hide the chapter", result.error);
}

/** For learner-side checks: may this learner see this placement question's chapter? */
export async function learnerMaySeeQuestion(viewer: Viewer, question: Pick<LearnerQuestion, "chapter">) {
  if (viewer.role !== "learner") return false;
  return (await learnerVisibleChapters(viewer, viewer.userId)).has(question.chapter);
}

/**
 * Withdraw/show events for each of one learner's placement attempts (0009).
 * Empty when 0009 is not applied: then every reviewed result of a submitted
 * chapter is visible, which is the per-question release rule without withdrawals.
 */
export async function resultEvents(viewer: Viewer, learnerId: string): Promise<Map<string, VisibilityEvent[]>> {
  await assertAccess(viewer, learnerId);
  const result = await db()
    .from("placement_result_visibility")
    .select("attempt_id, event, changed_at, question_attempts!inner(clerk_user_id)")
    .eq("question_attempts.clerk_user_id", learnerId);
  if (placementMissing(result.error)) return new Map();
  if (result.error) failed("load result visibility", result.error);
  const events = new Map<string, VisibilityEvent[]>();
  for (const row of result.data as unknown as { attempt_id: string; event: VisibilityEvent["event"]; changed_at: string }[]) {
    events.set(row.attempt_id, [...(events.get(row.attempt_id) ?? []), { event: row.event, changedAt: row.changed_at }]);
  }
  return events;
}

/** Withdraws, or shows again, one placement result. Reviewer only; adds a history row (never edits). */
export async function addResultEvent(viewer: Viewer, attemptId: string, event: VisibilityEvent["event"]) {
  if (viewer.role !== "reviewer") throw new StoreError("Only the reviewer can withdraw or show results.");
  const attempt = await attemptForReviewer(viewer.userId, attemptId); // access re-checked; null if not his learner
  if (!attempt || !isPlacementQuestionId(attempt.questionId)) throw new StoreError("That placement answer was not found.");
  const result = await db().from("placement_result_visibility").insert({ attempt_id: attempt.id, event, changed_by: viewer.userId });
  if (placementMissing(result.error)) throw new StoreError("Withdrawing results needs database migration 0009 on this database.");
  if (result.error) failed(event === "withdrawn" ? "withdraw the result" : "show the result again", result.error);
  return attempt;
}

/** Short-lived viewing links for question and option images. Images are not secret, but the bucket stays private. */
export async function imageLinks(paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const result = await db().storage.from(IMAGE_BUCKET).createSignedUrls(unique, IMAGE_LINK_SECONDS);
  if (result.error || !result.data) return new Map();
  return new Map(result.data.flatMap((entry) => (entry.path && entry.signedUrl ? [[entry.path, entry.signedUrl] as const] : [])));
}

export function imagePathsOf(questions: LearnerQuestion[]) {
  return questions.flatMap((question) => [question.image?.path ?? "", ...(question.options ?? []).map((option) => option.image?.path ?? "")]);
}
