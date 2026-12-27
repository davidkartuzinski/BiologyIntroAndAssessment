/**
 * Pure rules for email notifications. What counts as new, and how often a
 * person may be emailed, is decided in the database (migration 0019).
 */
import type { AccountRole } from "../auth/roles.ts";

export const KINDS = ["messages", "grading", "results", "lessons", "sign_ups"] as const;
export type Kind = (typeof KINDS)[number];
export type Choices = Record<Kind, boolean>;

export const KIND_TEXT: Record<Kind, { title: string; body: string }> = {
  messages: { title: "Messages", body: "Someone wrote to you, or a Live Coach replied." },
  grading: { title: "Answers to grade", body: "A student sent an answer that nobody has reviewed yet." },
  results: { title: "Graded answers", body: "Your work was reviewed." },
  lessons: { title: "New and revised lessons", body: "At most one email a day about lessons." },
  sign_ups: { title: "Sign-ups", body: "Someone is waiting for your approval, or a parent closed an account." },
};

const KINDS_FOR: Record<AccountRole, Kind[]> = {
  student: ["messages", "results", "lessons"],
  reviewer: ["messages", "grading"],
  administrator: ["messages", "grading", "sign_ups"],
};
export const kindsFor = (role: AccountRole): Kind[] => KINDS_FOR[role];

/** The kinds ticked on the Settings form. Kinds that don't belong to this role are left alone. */
export function readChoices(role: AccountRole, form: { get(name: string): unknown }): Partial<Choices> {
  return Object.fromEntries(kindsFor(role).map((kind) => [kind, form.get(kind) === "on"]));
}

type LessonLink = { subject: string; id: string };

/** One row of notifications_waiting: numbers, lesson titles and links, and never anyone's work. */
export type Waiting = {
  messages: number;
  grading: number;
  results: number;
  test_results: number;
  chapters: number;
  coach_replies: LessonLink[];
  lessons: (LessonLink & { title: string; revised: boolean })[];
  sign_ups: string[];
};
