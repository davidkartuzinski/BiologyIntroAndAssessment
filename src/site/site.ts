/**
 * Everything that makes this copy of the Ellee LMS "Lauren Studies".
 *
 * The study pages, sign-up, grading and API are the shared system. A name, an
 * address, a logo, colours (theme.css) or front-page wording belongs in this
 * folder, so a second site can replace the folder and keep the system.
 */
export const site = {
  /** Used as the site id on shared tables. Never change it once data exists. */
  id: "lauren-studies",
  name: "Lauren Studies",
  description: "Lessons for understanding, not simply for passing tests.",
  /** Where links in emails lead. */
  url: "https://www.laurenstudies.com",
  /** The senders of Live Coach emails and of notifications, on a domain verified at Resend. Mail programs cannot read theme.css, so its colours are repeated here. */
  mail: { from: "Lauren Studies <coach@mail.laurenstudies.com>", notificationsFrom: "Lauren Studies <news@mail.laurenstudies.com>", colors: { ink: "#14171f", soft: "#5a6070", link: "#2238b8", line: "#d5d8e0" } },
  logo: { src: "/brand/logo.webp", width: 480, height: 160 },
  copyright: "LaurenStudies.com",
  /** Where students look a word up outside the site. The word goes at the end of the address. */
  dictionary: { name: "Merriam-Webster", url: "https://www.merriam-webster.com/dictionary/" },
  /** Raise this with every change to the privacy page or terms that people must agree to again (src/site/legal.tsx). */
  policyVersion: 4,
  /** The contact address, backwards and in base64, so that programs collecting addresses do not find it. See readContact. */
  contact: "Z3JvLmVlbGxlQHRjYXRub2M=",
} as const;

export type SubjectId = "biology" | "mathematics" | "chemistry";

/** Shown to visitors. "planned" subjects have no lessons yet, so they are never offered as open. */
export const subjects: { id: SubjectId; name: string; status: "open" | "planned"; question: string; summary: string }[] = [
  { id: "biology", name: "Biology", status: "open", question: "A plant stays put. How do we know it is alive?", summary: "Cells, living things, and how scientists find out." },
  { id: "mathematics", name: "Mathematics", status: "planned", question: "Why isn’t (a + b)² just a² + b²?", summary: "See why a rule works before you use it." },
  { id: "chemistry", name: "Chemistry", status: "planned", question: "Where do the atoms go in a reaction?", summary: "What things are made of, and how they change." },
];

/**
 * Short lessons promoted to visitors: the title, the author and one question,
 * never the lesson itself. Set "ready" once the lesson can be opened.
 */
export const promotedLessons = [
  { title: "A Message to Garcia", author: "Elbert Hubbard, 1899", question: "What does it take to be given a job and simply get it done?", ready: false },
  { title: "The Richest Man in Babylon", author: "George S. Clason, 1926", question: "What happens if you keep a part of all you earn?", ready: false },
];

export const network = [
  { name: "LaurenStudies.com", href: "https://www.laurenstudies.com", summary: "One of the teaching sites on Ellee. Here you learn a subject until you understand it." },
  { name: "Ellee.org", href: "https://www.ellee.org", summary: "The learning system behind this site, and the home of the Teaching Patterns." },
  { name: "OpenApprentice.org", href: "https://openapprentice.org", summary: "Where people practise what they have learned through apprenticeships." },
];
