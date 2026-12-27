import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { getViewer, type Viewer } from "@/lib/auth/viewer";
import { knownSubjects, NO_SUBJECTS, subjectsFor, type SubjectAccess } from "@/lib/subjects/rules.ts";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site, subjects, type SubjectId } from "@/site/site";

/** The subjects each student may study (migration 0020). */

export class SubjectError extends Error {}

const rows = () => createServiceClient().from("student_subjects");
const missingTable = (error: { code?: string }) => error.code === "42P01" || error.code === "PGRST205";
/** Before script 0020 is run nobody can have been given fewer subjects, so everything stays as it was. */
const everything = (): SubjectAccess => ({ subjects: subjects.map((subject) => subject.id), asked: [] });

/** Asked once per page view, because the menu and the page both need it. */
export const getAccess = cache(async (userId: string): Promise<SubjectAccess> => {
  if (!isSupabaseConfigured()) return everything();
  const { data, error } = await rows().select("subjects, asked").eq("site", site.id).eq("clerk_user_id", userId).maybeSingle();
  if (error) {
    if (missingTable(error)) return everything();
    console.error(`[subjects] read failed: ${error.message}`);
    throw new SubjectError("Your subjects could not be loaded. Please try again.");
  }
  return data ?? NO_SUBJECTS;
});

type Person = Pick<Viewer, "userId" | "role">;

/** The subjects this person can open. When that cannot be read, none. */
export async function openSubjects({ userId, role }: Person): Promise<string[]> {
  if (role !== "learner") return subjectsFor(role, NO_SUBJECTS);
  return subjectsFor(role, await getAccess(userId).catch(() => NO_SUBJECTS));
}

export const canStudy = async (person: Person, subject: string) => (await openSubjects(person)).includes(subject);

/** For pages that belong to one subject. A student without it goes to Home, where they can ask for it. */
export async function requireSubject(subject: SubjectId, viewer?: Viewer): Promise<Viewer> {
  const person = viewer ?? (await getViewer());
  // A database problem shows the error page instead, because "you don't have this subject" would be wrong.
  if (person.role === "learner" && !(await getAccess(person.userId)).subjects.includes(subject)) redirect("/study");
  return person;
}

/** For the People page. Null when the list cannot be read. */
export async function listAccess(): Promise<Map<string, SubjectAccess> | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await rows().select("clerk_user_id, subjects, asked").eq("site", site.id);
  if (error) {
    console.error(`[subjects] list failed: ${error.message}`);
    return null;
  }
  return new Map(data.map((row) => [row.clerk_user_id, { subjects: row.subjects, asked: row.asked }]));
}

async function save(userId: string, change: Partial<SubjectAccess>, by: string) {
  const { error } = await rows().upsert({ site: site.id, clerk_user_id: userId, ...change, updated_by: by, updated_at: new Date().toISOString() });
  if (!error) return;
  console.error(`[subjects] save failed: ${error.message}`);
  throw new SubjectError(missingTable(error) ? "Choosing subjects needs database script 0020, which has not been run yet." : "The change could not be saved. Please try again.");
}

/** The caller must already be checked as an Administrator. Saving also answers what the student asked for. */
export const setSubjects = (administratorId: string, userId: string, chosen: string[]) => save(userId, { subjects: knownSubjects(chosen), asked: [] }, administratorId);

/** The caller must already be checked as a student. Asking opens nothing. */
export async function askForSubject(userId: string, subject: string) {
  const access = await getAccess(userId);
  if (knownSubjects([subject]).length === 0 || access.subjects.includes(subject) || access.asked.includes(subject)) return;
  await save(userId, { asked: knownSubjects([...access.asked, subject]) }, userId);
}
