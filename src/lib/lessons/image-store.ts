import "server-only";

import { randomUUID } from "node:crypto";
import type { ImageType } from "@/lib/attempts/logic";
import { LessonsNotReadyError, LessonStoreError } from "@/lib/lessons/store";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

/** Pictures for lessons, in a private bucket (migration 0018). Callers check the account first. */
const BUCKET = "lesson-images";

function bucket() {
  if (!isSupabaseConfigured()) throw new LessonsNotReadyError("Uploading is not connected in this environment.");
  return createServiceClient().storage.from(BUCKET);
}

export async function storeLessonImage(bytes: Uint8Array, type: ImageType): Promise<string> {
  const id = randomUUID();
  const { error } = await bucket().upload(`${site.id}/${id}`, bytes, { contentType: type, upsert: false });
  if (error) {
    if (/bucket not found/i.test(error.message)) throw new LessonsNotReadyError("Uploading pictures needs database script 0018, which has not been run yet.");
    console.error(`[lesson images] upload failed: ${error.message}`);
    throw new LessonStoreError("The picture could not be uploaded. Please try again.");
  }
  return id;
}

/** Whether a student may see this picture: it is in a lesson they can read. */
export async function studentMayReadImage(userId: string, id: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { data, error } = await createServiceClient().rpc("lesson_image_open", { p_site: site.id, p_user: userId, p_image: id });
  if (error) console.error(`[lesson images] subject check failed: ${error.message}`);
  return !error && data === true;
}

export async function readLessonImage(id: string): Promise<Blob | null> {
  const { data, error } = await bucket().download(`${site.id}/${id}`);
  return error ? null : data;
}
