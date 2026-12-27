/**
 * The notification email. Pure, so tests can read it. It says that something
 * is waiting and links to the site. It never holds an answer, a message, a
 * grade or a name, because a child's account may use a parent's address.
 */
import type { AccountRole } from "../auth/roles.ts";
import { privacy, render, type Email, type Part, type SiteMail } from "../coaching/email.ts";
import type { Waiting } from "./rules.ts";

type Item = { subject: string; line: string; path: string; button: string };

const lessonPath = ({ subject, id }: { subject: string; id: string }) => `/study/lessons/${subject}/${id}`;
/** The lesson itself when it is one lesson, and otherwise the dashboard. */
const samePath = (lessons: { subject: string; id: string }[]) => {
  const paths = new Set(lessons.map(lessonPath));
  return paths.size === 1 ? [...paths][0] : "/study";
};

export function itemsFor(role: AccountRole, waiting: Waiting): Item[] {
  const student = role === "student";
  const items: Item[] = [];
  const add = (count: number, one: string, many: (count: number) => string, path: string, button: string) => {
    if (count > 0) items.push({ subject: count === 1 ? one : many(count), line: `${count === 1 ? one : many(count)}.`, path, button });
  };
  add(waiting.sign_ups.length, "An account is waiting in Sign-ups", (n) => `${n} accounts are waiting in Sign-ups`, "/study/admin/sign-ups", "Open Sign-ups");
  add(waiting.messages, "You have a new message", (n) => `You have ${n} new messages`, student ? "/study/messages" : "/study/review/replies", "Read messages");
  add(waiting.grading, "An answer is waiting to be graded", (n) => `${n} answers are waiting to be graded`, "/study/review", "Open the Review Queue");
  add(waiting.results, "One of your answers was graded", (n) => `${n} of your answers were graded`, "/study/progress", "See the feedback");
  add(waiting.test_results, "A Placement Test result is ready", (n) => `${n} Placement Test results are ready`, "/study/placement", "See the results");
  add(waiting.coach_replies.length, "A Live Coach replied", (n) => `${n} Live Coach replies arrived`, student ? samePath(waiting.coach_replies) : "/study/review/coaches", "Read the reply");
  add(waiting.chapters, "A Placement Test chapter is open for you", (n) => `${n} Placement Test chapters are open for you`, "/study/placement", "Open the Placement Test");
  for (const lesson of waiting.lessons) {
    const subject = `${lesson.revised ? "Revised lesson" : "New lesson"}: ${lesson.title}`;
    items.push({ subject, line: subject, path: lessonPath(lesson), button: "Open the lesson" });
  }
  return items;
}

/** Null when there is nothing to say. */
export function notificationEmail(site: SiteMail, input: { role: AccountRole; waiting: Waiting; token: string }): Email | null {
  const items = itemsFor(input.role, input.waiting);
  if (items.length === 0) return null;
  const [first] = items;
  const parts: Part[] = items.length === 1
    ? [{ paragraphs: ["Hello,", first.line], button: { label: first.button, href: site.url + first.path } }]
    : [{ paragraphs: ["Hello,", `Here is what is new at ${site.name}:`] }, ...items.map((item): Part => ({ paragraphs: [item.line], link: { label: item.button, href: site.url + item.path } }))];
  return render(site, items.length === 1 ? first.subject : `${first.subject}, and more`, [
    ...parts,
    { small: [
      "You may need to sign in first. To keep your work private, we never put answers, messages or grades in an email.",
      `You got this email because this address belongs to an account at ${site.name}. Nobody reads replies to it.`,
    ], link: { label: "Choose which emails you get", href: `${site.url}/study/settings` } },
    { link: { label: "Stop these emails", href: `${site.url}/notifications/stop/${input.token}` } },
    { link: privacy(site) },
  ]);
}
