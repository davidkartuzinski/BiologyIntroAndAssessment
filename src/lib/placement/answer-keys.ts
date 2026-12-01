import "server-only";

import type { Viewer } from "@/lib/auth/viewer";
import { StoreError } from "@/lib/attempts/store";
import type { AnswerKey } from "@/lib/placement/logic";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";

/**
 * The ONLY module that reads placement_answer_keys (enforced by tests).
 * Reviewer only. Import it only from reviewer pages, reviewer actions and the
 * reviewer export — never from learner pages, actions or components.
 */
export async function answerKeys(viewer: Viewer, versions: { id: string; version: number }[]): Promise<Map<string, AnswerKey>> {
  if (viewer.role !== "reviewer") throw new StoreError("Answer keys are for the reviewer only.");
  if (!isSupabaseConfigured() || versions.length === 0) return new Map();
  const ids = [...new Set(versions.map((entry) => entry.id))];
  const result = await createServiceClient()
    .from("placement_answer_keys")
    .select("question_id, version, correct_option, model_answer, key_points, misconceptions, descriptors, teaching_note")
    .in("question_id", ids);
  if (result.error) {
    console.error(`[placement] load answer keys failed: ${result.error.message}`);
    throw new StoreError("Could not load the answer keys.");
  }
  const wanted = new Map(versions.map((entry) => [entry.id, entry.version]));
  const keys = new Map<string, AnswerKey>();
  for (const row of result.data as {
    question_id: string; version: number; correct_option: string | null; model_answer: string; key_points: string[];
    misconceptions: string[]; descriptors: AnswerKey["descriptors"]; teaching_note: string;
  }[]) {
    if (wanted.get(row.question_id) !== row.version) continue; // the key for the version being shown
    keys.set(row.question_id, {
      correctOption: row.correct_option,
      modelAnswer: row.model_answer,
      keyPoints: row.key_points,
      misconceptions: row.misconceptions,
      descriptors: row.descriptors,
      teachingNote: row.teaching_note,
    });
  }
  return keys;
}
