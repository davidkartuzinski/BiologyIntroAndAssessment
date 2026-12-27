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
  logo: { src: "/brand/logo.webp", width: 480, height: 160 },
} as const;

export type SubjectId = "biology" | "mathematics" | "chemistry";

/** Shown to visitors. "planned" subjects have no lessons yet, so they are never offered as open. */
export const subjects: { id: SubjectId; name: string; status: "open" | "planned"; question: string; summary: string }[] = [
  { id: "biology", name: "Biology", status: "open", question: "A plant stays put. How do we know it is alive?", summary: "Cells, living things, and how scientists find out." },
  { id: "mathematics", name: "Mathematics", status: "planned", question: "Why isn’t (a + b)² just a² + b²?", summary: "See why a rule works before you use it." },
  { id: "chemistry", name: "Chemistry", status: "planned", question: "Where do the atoms go in a reaction?", summary: "What things are made of, and how they change." },
];

export const patterns = [
  { name: "Look at it closely", summary: "Notice what is really there before you explain it." },
  { name: "Compare and Contrast", summary: "Say how two things are alike, then how they differ." },
  { name: "Explain it to someone", summary: "If a friend can follow you, you have understood it." },
  { name: "Make a problem", summary: "Write a problem of your own, then solve it." },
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
  { name: "OpenApprentice.org", href: "https://openapprentice.org", summary: "Where people find paid apprenticeships in the skills they learned on the Ellee sites." },
];
