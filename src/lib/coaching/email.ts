/**
 * The Live Coach emails. Pure, so tests can read them. All wording is
 * fixed except the lesson's own content and two short names.
 */
import type { TeachingPatternBlock } from "../../content/teaching-patterns/schema.ts";
import type { LessonFile } from "../lessons/format.ts";
import { COACH_LINK_DAYS, PARENT_LINK_DAYS } from "./rules.ts";

export type CoachBlock = Extract<TeachingPatternBlock, { pattern: "explain-it-to-someone" | "perform-and-report" }>;
export type Guidance = NonNullable<LessonFile["private"]["coaching"]>[number];
export type Activity = { lessonTitle: string; block: CoachBlock; guidance: Guidance | null };
export type Email = { subject: string; html: string; text: string };
export type SiteMail = { name: string; url: string; colors: { ink: string; soft: string; link: string; line: string } };

export const topicOf = (block: CoachBlock) => (block.pattern === "explain-it-to-someone" ? block.props.topic : block.props.skill);

export type Part = { heading?: string; paragraphs?: string[]; list?: string[]; button?: { label: string; href: string }; small?: string[]; link?: { label: string; href: string } };

/** What a coach needs to know about the topic. The email, the reply page and the parent's page all use it. */
export function topicParts({ block, guidance }: Activity, knowsTopic: boolean): Part[] {
  const parts: Part[] = [];
  if (block.pattern === "perform-and-report") {
    parts.push({ heading: "Stay safe", list: block.props.safety });
    if (block.props.steps.length > 0) parts.push({ heading: "What the student will do", list: block.props.steps });
  }
  if (guidance) parts.push({ heading: knowsTopic ? "How far this lesson goes" : "The topic in simple terms", paragraphs: knowsTopic ? guidance.expertExplanation : guidance.simpleExplanation });
  if (block.pattern === "perform-and-report") parts.push({ heading: "What to look for", list: block.props.checklist.map((item) => item.criterion) });
  else parts.push({ heading: "What the explanation should cover", list: block.props.mustCover });
  if (guidance) parts.push({ heading: "Signs that it is going well", list: guidance.listenFor });
  return parts;
}

const escape = (value: string) => value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

export function render(site: SiteMail, subject: string, parts: Part[]): Email {
  const { ink, soft, link, line } = site.colors;
  const paragraph = (value: string, style = "") => `<p style="margin:0 0 14px;${style}">${escape(value).replaceAll("\n", "<br>")}</p>`;
  const html = parts.map((part) => [
    part.heading ? `<h2 style="margin:26px 0 8px;font-size:18px;line-height:1.3">${escape(part.heading)}</h2>` : "",
    ...(part.paragraphs ?? []).map((value) => paragraph(value)),
    part.list ? `<ul style="margin:0 0 14px;padding-left:22px">${part.list.map((item) => `<li style="margin:0 0 6px">${escape(item)}</li>`).join("")}</ul>` : "",
    part.button ? `<p style="margin:26px 0"><a href="${escape(part.button.href)}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:${link};color:#ffffff;font-weight:bold;text-decoration:none">${escape(part.button.label)}</a></p>` : "",
    ...(part.small ?? []).map((value) => paragraph(value, `font-size:14px;color:${soft}`)),
    part.link ? `<p style="margin:0 0 14px;font-size:14px"><a href="${escape(part.link.href)}" style="color:${link}">${escape(part.link.label)}</a></p>` : "",
  ].join("")).join("");
  const text = parts.map((part) => [
    ...(part.heading ? [part.heading.toUpperCase()] : []),
    ...(part.paragraphs ?? []),
    ...(part.list ? [part.list.map((item) => `- ${item}`).join("\n")] : []),
    ...(part.button ? [`${part.button.label}:\n${part.button.href}`] : []),
    ...(part.small ?? []),
    ...(part.link ? [`${part.link.label}:\n${part.link.href}`] : []),
  ].join("\n\n")).join("\n\n");
  return {
    subject,
    text: `${text}\n`,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(subject)}</title></head><body style="margin:0;padding:0;background:#ffffff"><div style="max-width:600px;margin:0 auto;padding:28px 22px;font-family:Georgia,serif;font-size:17px;line-height:1.55;color:${ink}"><p style="margin:0 0 24px;padding-bottom:12px;border-bottom:2px solid ${ink};font-weight:bold">${escape(site.name)}</p>${html}</div></body></html>`.replace("</div></body>", `<p style="margin:26px 0 0;padding-top:12px;border-top:1px solid ${line};font-size:13px;color:${soft}">Powered by Ellee.org</p></div></body>`),
  };
}

const stopLink = (site: SiteMail, token: string) => ({ label: "Don’t email me again", href: `${site.url}/coach/stop/${token}` });
export const privacy = (site: SiteMail) => ({ label: "How we use your information", href: `${site.url}/privacy` });
const NO_REPLIES = "Nobody reads replies to this email address, so please use the button.";

export function coachEmail(site: SiteMail, input: { studentName: string; coachName: string; knowsTopic: boolean; activity: Activity; token: string }): Email {
  const { studentName, coachName, activity } = input;
  const shows = activity.block.pattern === "perform-and-report";
  const about = shows ? "show you a skill" : "explain something to you";
  return render(site, `${studentName} would like to ${about}`, [
    { paragraphs: [
      `Hello ${coachName},`,
      `${studentName} is studying “${activity.lessonTitle}” at ${site.name}, and chose you as their Live Coach. ${studentName} would like to ${about}: ${topicOf(activity.block)}.`,
      `${shows ? "Showing" : "Explaining"} something to a real person is one of the best ways to learn it. You don’t need an account${input.knowsTopic ? "" : ", or to know the topic already"}.`,
    ] },
    { heading: "What to do", list: [
      `Find a few minutes with ${studentName}, in person or on a call.`,
      shows ? "Watch, and ask about anything you’re not sure of." : "Listen, and ask about anything that isn’t clear to you.",
      "Then press the button below and say how it went.",
    ] },
    { paragraphs: [`You are coaching, not marking. There is no pass or fail, and nothing depends on a right or wrong answer. ${studentName} will be tested in other ways later.`] },
    ...topicParts(activity, input.knowsTopic),
    { button: { label: "Say how it went", href: `${site.url}/coach/reply/${input.token}` }, small: [
      `This private link is for you alone and works for ${COACH_LINK_DAYS} days. You can also use it to say that you can’t help this time. ${NO_REPLIES}`,
      `You got this email because ${studentName} typed your address. We won’t write again unless you say yes, or another student asks for your help.`,
    ], link: stopLink(site, input.token) },
    { link: privacy(site) },
    { link: { label: `Curious yourself? See what you can learn at ${site.name}`, href: site.url } },
  ]);
}

export function parentEmail(site: SiteMail, input: { parentName: string; studentName: string; coachName: string; coachEmail: string; activity: Activity; token: string }): Email {
  const { studentName, coachName, activity } = input;
  const shows = activity.block.pattern === "perform-and-report";
  return render(site, `May ${coachName} be ${studentName}’s Live Coach?`, [
    { paragraphs: [
      `Hello ${input.parentName},`,
      `${studentName} is studying “${activity.lessonTitle}” at ${site.name} and would like to ${shows ? "show a skill to" : "explain something to"} a real person: ${topicOf(activity.block)}.`,
    ] },
    { heading: "The person they chose", paragraphs: [`${coachName}, ${input.coachEmail}`] },
    { paragraphs: [`You agreed to ${studentName}’s account, so we ask you first. We send nothing to ${coachName} unless you approve. Please approve only someone you know and trust.`] },
    { button: { label: "See the details and decide", href: `${site.url}/coach/approve/${input.token}` }, small: [`This private link is for you alone and works for ${PARENT_LINK_DAYS} days. ${NO_REPLIES}`], link: stopLink(site, input.token) },
    { link: privacy(site) },
  ]);
}

/** Checks that email arrives. Nothing in it comes from a lesson or a student. */
export function deliveryTestEmail(site: SiteMail): Email {
  return render(site, `Test email from ${site.name}`, [
    { paragraphs: ["Hello,", `This is a test. If you can read it, ${site.name} can send email to this address.`] },
    { heading: "What to check", list: [
      "Did it arrive in your inbox, or in spam or promotions?",
      `Is the sender ${site.name}?`,
      "Does the button below open the site?",
    ] },
    { button: { label: `Open ${site.name}`, href: site.url }, small: ["An administrator of the site sent this. There is nothing else to do."] },
  ]);
}
