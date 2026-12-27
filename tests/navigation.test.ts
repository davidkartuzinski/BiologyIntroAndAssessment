import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { activeHref, ancestorGroups, buildNav, type NavNode } from "../src/components/nav/nav-config.ts";

const outline = (nodes: NavNode[], depth = 0): string[] =>
  nodes.flatMap((node) => [
    `${"  ".repeat(depth)}${node.kind === "label" ? node.label.toUpperCase() : node.label}`,
    ...(node.kind === "group" ? outline(node.children, depth + 1) : []),
  ]);

const links = (nodes: NavNode[]): string[] =>
  nodes.flatMap((node) => (node.kind === "link" ? [node.href] : node.kind === "group" ? [...(node.href ? [node.href] : []), ...links(node.children)] : []));

test("nav: the Administrator's menu", () => {
  assert.deepEqual(outline(buildNav("administrator")), [
    "Home",
    "Review Queue",
    "Messages",
    "Live Coaches",
    "Sign-ups",
    "People",
    "SUBJECTS",
    "Biology",
    "  Introduction",
    "  Lessons",
    "  Course Map",
    "  Placement Results",
    "  Resources",
    "  Dictionary",
    "  Edit dictionary",
    "Mathematics",
    "  Lessons",
    "Chemistry",
    "  Lessons",
    "WHOLE SITE",
    "Lesson Drafts",
    "Teaching Patterns",
    "Export",
    "Settings",
  ]);
});

test("nav: a reviewer has the grading pages and none of the Administrator's", () => {
  assert.deepEqual(outline(buildNav("reviewer")), [
    "Home",
    "Review Queue",
    "Messages",
    "Live Coaches",
    "SUBJECTS",
    "Biology",
    "  Introduction",
    "  Lessons",
    "  Course Map",
    "  Placement Results",
    "  Resources",
    "  Dictionary",
    "Mathematics",
    "  Lessons",
    "Chemistry",
    "  Lessons",
    "Settings",
  ]);
});

test("nav: a student sees only their subjects, messages and settings; an account not yet approved sees no menu", () => {
  assert.deepEqual(outline(buildNav("learner")), [
    "Home",
    "MY SUBJECTS",
    "Biology",
    "  Introduction",
    "  Lessons",
    "  Course Map",
    "  Placement Test",
    "  Progress",
    "  Resources",
    "  Dictionary",
    "Mathematics",
    "  Lessons",
    "Chemistry",
    "  Lessons",
    "YOU",
    "Messages",
    "Settings",
  ]);
  assert.ok(!links(buildNav("learner")).some((href) => href.startsWith("/study/review") || href.startsWith("/study/admin")));
  assert.deepEqual(buildNav(null), []);
});

test("nav: every staff page checks the role itself, and the Administrator's pages turn a reviewer away", () => {
  const reviewer = links(buildNav("reviewer"));
  for (const href of links(buildNav("administrator")).filter((path) => path.startsWith("/study/review") || path.startsWith("/study/admin"))) {
    const check = reviewer.includes(href) ? /await requireRole\("reviewer"\)/ : /await requireAdministrator\(\)/;
    assert.match(readFileSync(`src/app${href}/page.tsx`, "utf8"), check, href);
  }
});

test("nav: the glossary editor is for the Administrator, with one reading Dictionary link", () => {
  const all = links(buildNav("administrator"));
  assert.ok(all.includes("/study/review/glossary"));
  assert.equal(all.filter((href) => href === "/study/glossary").length, 1);
});

test("nav: every destination is an existing page (existing URLs kept)", () => {
  const toFile = (href: string) => `src/app${href}/page.tsx`;
  for (const href of links(buildNav("administrator"))) assert.ok(existsSync(toFile(href)) || existsSync(href.startsWith("/study/lessons/") ? "src/app/study/lessons/[subject]/page.tsx" : "src/app/study/units/[unitId]/page.tsx"), href);
  const hidden = buildNav("learner", ["lessons-biology", "lessons-mathematics", "lessons-chemistry"]);
  assert.ok(!outline(hidden).some((label) => ["Mathematics", "Chemistry", "  Lessons"].includes(label)), "no subject is shown before its first lesson");
  for (const href of ["/study", "/study/course", "/study/resources", "/study/library", "/study/progress", "/study/glossary", "/study/settings", "/study/review", "/study/review/glossary", "/study/courses/math", "/study/courses/chemistry"]) {
    assert.ok(existsSync(toFile(href)), `${href} page exists`);
  }
});

test("nav: Math and Chemistry placeholders say Coming soon", () => {
  assert.match(readFileSync("src/app/study/courses/math/page.tsx", "utf8"), /Math — Coming soon/);
  assert.match(readFileSync("src/app/study/courses/chemistry/page.tsx", "utf8"), /Chemistry — Coming soon/);
});

test("nav: active page uses the most specific match and opens its ancestor groups", () => {
  const nav = buildNav("administrator");
  assert.equal(activeHref("/study/units/introduction/section-b", nav), "/study/units/introduction");
  assert.deepEqual(ancestorGroups("/study/units/introduction", nav), ["biology"]);
  assert.equal(activeHref("/study/review/glossary", nav), "/study/review/glossary");
  assert.deepEqual(ancestorGroups("/study/review/glossary", nav), ["biology"]);
  assert.equal(activeHref("/study/review/1234", nav), "/study/review");
  assert.deepEqual(ancestorGroups("/study/review", nav), []);
  assert.equal(activeHref("/study", nav), "/study");
  assert.deepEqual(ancestorGroups("/study", nav), []);
  assert.deepEqual(ancestorGroups("/study/glossary", nav), ["biology"]);
});

test("nav: badges stay on Progress and Review Queue", () => {
  const find = (nodes: NavNode[], id: string): NavNode | undefined => {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.kind === "group") {
        const hit = find(node.children, id);
        if (hit) return hit;
      }
    }
  };
  const nav = buildNav("administrator");
  assert.equal((find(buildNav("learner"), "progress") as { badge?: string }).badge, "unread-feedback");
  assert.equal((find(nav, "sign-ups") as { badge?: string }).badge, "new-sign-ups");
  assert.equal((find(nav, "review-queue") as { badge?: string }).badge, "pending-review");
});

test("nav: controls are accessible buttons/links, the old flat menu is gone", () => {
  const source = readFileSync("src/components/nav/study-nav.tsx", "utf8");
  assert.match(source, /aria-expanded=\{open\}/);
  assert.match(source, /aria-controls=\{listId\}/);
  assert.match(source, /aria-label=\{`\$\{open \? "Collapse" : "Expand"\} \$\{node.label\}`\}/);
  assert.match(source, /type="button"/);
  assert.match(source, /aria-current/);
  const sidebar = readFileSync("src/components/study-sidebar.tsx", "utf8");
  assert.doesNotMatch(sidebar, /const navigation = \[/);
  assert.equal(existsSync("src/components/role-nav-links.tsx"), false);
});
