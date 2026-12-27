/** Which subjects a student may study. Pure, so the rules are unit-tested. */
import { subjects as siteSubjects, type SubjectId } from "../../site/site.ts";
import type { Role } from "../auth/roles.ts";

export type SubjectAccess = { subjects: string[]; asked: string[] };
export const NO_SUBJECTS: SubjectAccess = { subjects: [], asked: [] };
const ALL: string[] = siteSubjects.map((subject) => subject.id);

/** Staff work in every subject. A student has the ones an Administrator gave them. */
export const subjectsFor = (role: Role, access: SubjectAccess): string[] => (role === "learner" ? access.subjects : ALL);

/** Keeps what this site really has, once each. */
export const knownSubjects = (values: unknown[]): string[] => ALL.filter((id) => values.includes(id));

export const subjectName = (id: string) => siteSubjects.find((subject) => subject.id === id)?.name ?? id;

/** What a student can ask for: subjects with something to study, that they don't have yet. */
export function askable(access: SubjectAccess, withLessons: string[]): SubjectId[] {
  return siteSubjects.filter(({ id, status }) => (status === "open" || withLessons.includes(id)) && !access.subjects.includes(id)).map((subject) => subject.id);
}
