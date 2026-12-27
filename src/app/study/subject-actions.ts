"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { askForSubject, SubjectError } from "@/lib/subjects/store";

export async function askForSubjectAction(subject: string): Promise<{ ok: boolean; message: string }> {
  const viewer = await getViewer();
  if (viewer.role !== "learner") return { ok: false, message: "Only a student can ask for a subject." };
  try {
    await askForSubject(viewer.userId, String(subject));
    refresh();
    return { ok: true, message: "Your teacher will see that you asked." };
  } catch (error) {
    if (error instanceof SubjectError) return { ok: false, message: error.message };
    throw error;
  }
}
