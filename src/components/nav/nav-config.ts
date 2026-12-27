/**
 * Sidebar structure, one menu per role. Pure data, so it is unit-tested.
 * A reviewer grades and answers messages. An administrator does that and runs the site.
 */
export type NavRole = "learner" | "reviewer" | "administrator" | null;
export type BadgeKey = "unread-feedback" | "pending-review" | "unread-messages" | "new-placement-results" | "new-placement-answers" | "new-sign-ups" | "subject-requests";

export type NavLink = { kind: "link"; id: string; label: string; href: string; badge?: BadgeKey };
export type NavLabel = { kind: "label"; id: string; label: string };
export type NavGroup = {
  kind: "group";
  id: string;
  label: string;
  /** Existing page for the group heading, if one exists. */
  href?: string;
  children: NavNode[];
};
export type NavNode = NavLink | NavLabel | NavGroup;

/** Subjects beside Biology. NavData hides each "lessons-" link until a lesson is published, and its group with it. */
const MORE_SUBJECTS: NavNode[] = [
  { kind: "group", id: "mathematics", label: "Mathematics", children: [{ kind: "link", id: "lessons-mathematics", label: "Lessons", href: "/study/lessons/mathematics" }] },
  { kind: "group", id: "chemistry", label: "Chemistry", children: [{ kind: "link", id: "lessons-chemistry", label: "Lessons", href: "/study/lessons/chemistry" }] },
];

const STUDENT: NavNode[] = [
  { kind: "link", id: "home", label: "Home", href: "/study" },
  { kind: "label", id: "my-subjects", label: "My subjects" },
  {
    kind: "group",
    id: "biology",
    label: "Biology",
    children: [
      { kind: "link", id: "intro-unit", label: "Introduction", href: "/study/units/introduction" },
      { kind: "link", id: "lessons-biology", label: "Lessons", href: "/study/lessons/biology" },
      { kind: "link", id: "course-map", label: "Course Map", href: "/study/course" },
      { kind: "link", id: "placement-test", label: "Placement Test", href: "/study/placement", badge: "new-placement-results" },
      { kind: "link", id: "progress", label: "Progress", href: "/study/progress", badge: "unread-feedback" },
      { kind: "link", id: "resources", label: "Resources", href: "/study/resources" },
      { kind: "link", id: "glossary", label: "Dictionary", href: "/study/glossary" },
    ],
  },
  ...MORE_SUBJECTS,
  { kind: "label", id: "you", label: "You" },
  { kind: "link", id: "learner-messages", label: "Messages", href: "/study/messages", badge: "unread-messages" },
  { kind: "link", id: "settings", label: "Settings", href: "/study/settings" },
];

const ADMINISTRATOR: NavNode[] = [
  { kind: "link", id: "home", label: "Home", href: "/study" },
  { kind: "link", id: "review-queue", label: "Review Queue", href: "/study/review", badge: "pending-review" },
  { kind: "link", id: "coach-messages", label: "Messages", href: "/study/review/replies", badge: "unread-messages" },
  { kind: "link", id: "live-coaches", label: "Live Coaches", href: "/study/review/coaches" },
  { kind: "link", id: "sign-ups", label: "Sign-ups", href: "/study/admin/sign-ups", badge: "new-sign-ups" },
  { kind: "link", id: "people", label: "People", href: "/study/admin/people", badge: "subject-requests" },
  { kind: "label", id: "subjects", label: "Subjects" },
  {
    kind: "group",
    id: "biology",
    label: "Biology",
    children: [
      { kind: "link", id: "intro-unit", label: "Introduction", href: "/study/units/introduction" },
      { kind: "link", id: "lessons-biology", label: "Lessons", href: "/study/lessons/biology" },
      { kind: "link", id: "course-map", label: "Course Map", href: "/study/course" },
      { kind: "link", id: "placement-results", label: "Placement Results", href: "/study/review/placement", badge: "new-placement-answers" },
      { kind: "link", id: "resources", label: "Resources", href: "/study/resources" },
      { kind: "link", id: "glossary", label: "Dictionary", href: "/study/glossary" },
      { kind: "link", id: "glossary-editor", label: "Edit dictionary", href: "/study/review/glossary" },
    ],
  },
  ...MORE_SUBJECTS,
  { kind: "label", id: "whole-site", label: "Whole site" },
  { kind: "link", id: "lesson-drafts", label: "Lesson Drafts", href: "/study/review/lessons" },
  { kind: "link", id: "teaching-patterns", label: "Teaching Patterns", href: "/study/review/teaching-patterns" },
  { kind: "link", id: "export", label: "Export", href: "/study/review/export" },
  { kind: "link", id: "settings", label: "Settings", href: "/study/settings" },
];

/** Pages behind requireAdministrator. Keep in step with the pages; tests/navigation.test.ts compares them. */
export const ADMINISTRATOR_ONLY = ["sign-ups", "people", "glossary-editor", "whole-site", "lesson-drafts", "teaching-patterns", "export"];

/**
 * Each role has its own menu. Only pages that exist are listed; a menu never
 * grants access, because every page checks the role itself.
 * hiddenIds: links to leave out for this person even though the role could
 * open them (for example the Placement Test before any chapter is visible).
 */
export function buildNav(role: NavRole, hiddenIds: string[] = []): NavNode[] {
  // Not approved yet (or still loading): no menu at all.
  if (role === null) return [];
  if (role === "learner") return prune(STUDENT, new Set(hiddenIds));
  return prune(ADMINISTRATOR, new Set(role === "administrator" ? hiddenIds : [...hiddenIds, ...ADMINISTRATOR_ONLY]));
}

/** Removes hidden links and groups, then groups left with no links. */
function prune(nodes: NavNode[], hidden: Set<string>): NavNode[] {
  return nodes.flatMap((node): NavNode[] => {
    if (hidden.has(node.id)) return [];
    if (node.kind !== "group") return [node];
    const children = prune(node.children, hidden);
    return children.length ? [{ ...node, children }] : [];
  });
}

/** Longest-prefix match, so /study/review/glossary activates only the editor, not the queue. */
export function activeHref(pathname: string, nodes: NavNode[]): string | null {
  const hrefs: string[] = [];
  const walk = (list: NavNode[]) => {
    for (const node of list) {
      if (node.kind === "link") hrefs.push(node.href);
      if (node.kind === "group") {
        if (node.href) hrefs.push(node.href);
        walk(node.children);
      }
    }
  };
  walk(nodes);
  const matches = hrefs.filter((href) => pathname === href || (href !== "/study" && pathname.startsWith(`${href}/`)));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Ids of groups containing the active destination; these are opened to reveal it. */
export function ancestorGroups(href: string | null, nodes: NavNode[]): string[] {
  if (!href) return [];
  for (const node of nodes) {
    if (node.kind !== "group") continue;
    if (node.href === href) return [];
    const inside = (list: NavNode[]): boolean =>
      list.some((child) => (child.kind === "link" && child.href === href) || (child.kind === "group" && (child.href === href || inside(child.children))));
    if (inside(node.children)) return [node.id, ...ancestorGroups(href, node.children)];
  }
  return [];
}

/**
 * The new-messages signal: a red dot (never colour alone) plus this text for
 * screen readers. Null when there is nothing unread, so the dot is hidden.
 */
/** Red-dot text for newly visible Placement Test results; null hides the dot. */
export function newResultsLabel(count: number | undefined): string | null {
  const n = count ?? 0;
  return n > 0 ? `New results: ${n}` : null;
}

export function newMessagesLabel(count: number | undefined): string | null {
  const n = count ?? 0;
  return n > 0 ? `New messages: ${n} unread` : null;
}
