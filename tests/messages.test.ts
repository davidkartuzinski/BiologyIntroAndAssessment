import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { activeHref, ancestorGroups, buildNav, newMessagesLabel, type NavNode } from "../src/components/nav/nav-config.ts";
import { nextReadMarker, unreadByQuestion, type Reply } from "../src/lib/replies/logic.ts";

const read = (path: string) => readFileSync(path, "utf8");
/** Source without comments, so only code and visible text are checked. */
const code = (path: string) => read(path).replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const outline = (nodes: NavNode[], depth = 0): string[] =>
  nodes.flatMap((node) => [
    `${"  ".repeat(depth)}${node.kind === "label" ? node.label.toUpperCase() : node.label}`,
    ...(node.kind === "group" ? outline(node.children, depth + 1) : []),
  ]);
const hrefs = (nodes: NavNode[]): string[] =>
  nodes.flatMap((node) => (node.kind === "link" ? [node.href] : node.kind === "group" ? [...(node.href ? [node.href] : []), ...hrefs(node.children)] : []));

// 1. Wording ----------------------------------------------------------------

const UI_FILES = [
  "src/app/study/page.tsx",
  "src/app/study/review/page.tsx",
  "src/app/study/review/replies/page.tsx",
  "src/app/study/messages/page.tsx",
  "src/app/study/review/[attemptId]/page.tsx",
  "src/app/study/units/[unitId]/assessment/page.tsx",
  "src/components/replies/reply-thread.tsx",
  "src/components/replies/new-messages-dot.tsx",
  "src/components/nav/nav-config.ts",
  "src/components/nav/study-nav.tsx",
  "src/app/study/reply-actions.ts",
  "src/lib/replies/store.ts",
];

test("messages: the feature is called Messages; 'Replies' and 'new reply' no longer appear as its name", () => {
  for (const file of UI_FILES) {
    const text = code(file);
    assert.doesNotMatch(text, /["'>`][^"'<`]*\bReplies\b/, `${file} still names the feature "Replies"`);
    assert.doesNotMatch(text, /new repl(y|ies)|New reply|send replies|Replies are/i, file);
  }
  assert.match(code("src/app/study/review/replies/page.tsx"), /title="Messages"/);
  assert.match(code("src/app/study/messages/page.tsx"), /title="Messages"/);
  assert.match(code("src/app/study/page.tsx"), />Messages<\/h2>/);
  assert.match(code("src/app/study/review/page.tsx"), /\n\s*Messages\n/);
});

test("messages: the reply box keeps its 'Reply to feedback' wording, and review wording is untouched", () => {
  assert.match(code("src/app/study/units/[unitId]/assessment/page.tsx"), /label="Reply to feedback"/);
  assert.match(code("src/app/study/messages/page.tsx"), /label="Reply to feedback"/);
  assert.match(code("src/components/replies/reply-thread.tsx"), /"Send reply"/);
  assert.match(code("src/app/study/review/page.tsx"), /Awaiting review \(\{awaiting\.length\}\)/);
  assert.match(code("src/app/study/review/[attemptId]/page.tsx"), /Human reviews/);
});

// 2. Menu position and visibility ---------------------------------------------

test("messages: Lauren's Messages link is under Student Dashboard, above COURSES", () => {
  const lines = outline(buildNav("learner"));
  // Placement Test (approved 2026-12-02) sits between Messages and COURSES; Messages stays first.
  assert.deepEqual(lines.slice(0, 4), ["Student Dashboard", "  Messages", "  Placement Test", "  COURSES"]);
  assert.equal(lines.filter((line) => line.trim() === "Messages").length, 1);
  assert.ok(hrefs(buildNav("learner")).includes("/study/messages"));
  assert.ok(!hrefs(buildNav("learner")).includes("/study/review/replies"));
});

test("messages: David's Messages link is in Coach Dashboard directly above Review Queue, and only there", () => {
  const lines = outline(buildNav("reviewer"));
  const coach = lines.indexOf("Coach Dashboard");
  // Placement Results (approved 2026-12-02) sits between Messages and Review Queue; Messages stays first.
  assert.deepEqual(lines.slice(coach, coach + 4), ["Coach Dashboard", "  Messages", "  Placement Results", "  Review Queue"]);
  assert.equal(lines.filter((line) => line.trim() === "Messages").length, 1); // not also in Student Dashboard
  assert.ok(hrefs(buildNav("reviewer")).includes("/study/review/replies"));
  assert.ok(!hrefs(buildNav("reviewer")).includes("/study/messages"));
});

test("messages: people who cannot use a messages page do not see a Messages link", () => {
  const lines = outline(buildNav(null));
  assert.ok(!lines.some((line) => line.trim() === "Messages"));
  assert.ok(!hrefs(buildNav(null)).some((href) => href === "/study/messages" || href === "/study/review/replies"));
  // The pages themselves enforce the same rule (unchanged permissions).
  assert.match(read("src/app/study/messages/page.tsx"), /await requireRole\("learner"\)/);
  assert.match(read("src/app/study/review/replies/page.tsx"), /await requireRole\("reviewer"\)/);
});

test("messages: the Messages pages exist at the kept URLs and are highlighted when open", () => {
  assert.ok(existsSync("src/app/study/messages/page.tsx"));
  assert.ok(existsSync("src/app/study/review/replies/page.tsx")); // existing URL kept, not renamed
  const reviewer = buildNav("reviewer");
  assert.equal(activeHref("/study/review/replies", reviewer), "/study/review/replies"); // not Review Queue
  assert.deepEqual(ancestorGroups("/study/review/replies", reviewer), ["coach"]);
  assert.equal(activeHref("/study/review/abc", reviewer), "/study/review"); // queue highlighting unchanged
  const learner = buildNav("learner");
  assert.equal(activeHref("/study/messages", learner), "/study/messages");
  assert.deepEqual(ancestorGroups("/study/messages", learner), ["student"]);
});

// 3. The red dot ----------------------------------------------------------------

const LAUREN = "user_lauren";
const DAVID = "user_david";
let n = 0;
const msg = (from: "learner" | "reviewer", createdAt: string, questionId = "intro-q9"): Reply => ({
  id: `m${++n}`, learnerId: LAUREN, questionId, senderId: from === "learner" ? LAUREN : DAVID, senderRole: from, body: "Hi", attemptId: null, createdAt,
});
const total = (counts: Map<string, number>) => [...counts.values()].reduce((sum, value) => sum + value, 0);

test("messages: the dot shows only when there are unread messages, with a text alternative", () => {
  assert.equal(newMessagesLabel(0), null);
  assert.equal(newMessagesLabel(undefined), null);
  assert.equal(newMessagesLabel(1), "New messages: 1 unread");
  assert.equal(newMessagesLabel(3), "New messages: 3 unread");
});

test("messages: the dot appears for an unread message and disappears once the thread is opened", () => {
  const thread = [msg("learner", "2026-12-01T08:00:00Z"), msg("reviewer", "2026-12-01T09:00:00Z")];
  const before = total(unreadByQuestion(thread, LAUREN, new Map()));
  assert.equal(newMessagesLabel(before), "New messages: 1 unread");
  // Opening the thread uses the existing read marker.
  const marker = nextReadMarker(undefined, "2026-12-01T09:00:00Z", Date.parse("2026-12-01T10:00:00Z"))!;
  assert.equal(newMessagesLabel(total(unreadByQuestion(thread, LAUREN, new Map([["intro-q9", marker]])))), null);
});

test("messages: each person's dot counts only messages from the other person, using their own read markers", () => {
  const thread = [msg("learner", "2026-12-01T08:00:00Z"), msg("learner", "2026-12-01T08:30:00Z", "intro-q1"), msg("reviewer", "2026-12-01T09:00:00Z")];
  assert.equal(total(unreadByQuestion(thread, LAUREN, new Map())), 1); // David's message only
  assert.equal(total(unreadByQuestion(thread, DAVID, new Map())), 2); // Lauren's messages only
  // Lauren opening her threads does not clear David's dot (markers are per person).
  const laurenRead = new Map([["intro-q9", "2026-12-01T09:00:00Z"], ["intro-q1", "2026-12-01T09:00:00Z"]]);
  assert.equal(total(unreadByQuestion(thread, LAUREN, laurenRead)), 0);
  assert.equal(total(unreadByQuestion(thread, DAVID, new Map())), 2);
  // The read markers loaded are always the signed-in person's own, and the count is for that person.
  const store = read("src/lib/replies/store.ts");
  assert.match(store, /from\("reply_reads"\)\.select\("question_id, last_read_at"\)\.eq\("clerk_user_id", viewer\.userId\)/);
  assert.match(store, /unreadByQuestion\(threads\.replies, viewer\.userId, threads\.reads\)/);
  const navData = read("src/components/nav/nav-data.tsx");
  assert.match(navData, /unreadReplySummary\(\{ userId, role \}\)/); // userId from the verified Clerk session
  assert.match(navData, /"unread-messages": messages/);
});

test("messages: both menu links carry the unread-messages dot, and the sidebar draws it left of the label", () => {
  const find = (nodes: NavNode[], id: string): NavNode | undefined => {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.kind === "group") {
        const hit = find(node.children, id);
        if (hit) return hit;
      }
    }
  };
  assert.equal((find(buildNav("learner"), "learner-messages") as { badge?: string }).badge, "unread-messages");
  assert.equal((find(buildNav("reviewer"), "coach-messages") as { badge?: string }).badge, "unread-messages");
  const nav = code("src/components/nav/study-nav.tsx");
  // Dots are drawn before the label (Messages, and new Placement Test results).
  assert.match(nav, /<NewMessagesDot count=\{counts\["unread-messages"\]\} \/> : null\}\s*\{node\.badge === "new-placement-results" \? <NewMessagesDot count=\{counts\["new-placement-results"\]\} \/> : null\}\s*<span>\{node\.label\}<\/span>/);
  assert.match(nav, /if \(badge === "unread-messages"\) return <NewMessagesText count=\{n\} \/>/);
  // The same menu tree is used for the desktop sidebar and the phone menu.
  assert.match(read("src/components/ui/sidebar.tsx"), /isMobile[\s\S]*<Sheet/);
});

test("messages: the dot is decorative and the text alternative is read out", () => {
  const dot = code("src/components/replies/new-messages-dot.tsx");
  assert.match(dot, /aria-hidden/);
  assert.match(dot, /bg-red-600/);
  assert.match(dot, /className="sr-only">, \{label\}/);
  assert.match(dot, /if \(!newMessagesLabel\(count\)\) return null/);
});

// 4. Review Queue button --------------------------------------------------------

test("messages: the Review Queue page has a Messages button with the dot, opening the messages page", () => {
  const page = code("src/app/study/review/page.tsx");
  assert.match(page, /<Button asChild variant="outline"[^>]*>\s*<Link href="\/study\/review\/replies">\s*<NewMessagesDot count=\{replies\?\.total\} \/>\s*Messages/);
  assert.match(page, /<NewMessagesText count=\{replies\?\.total\} \/>/);
  // A real link inside the button, so Tab, Enter and touch all work.
  assert.doesNotMatch(page, /onClick/);
});

test("messages: queue counts and Awaiting review status are unchanged", () => {
  const page = code("src/app/study/review/page.tsx");
  // Introductory items only (2026-12-02): Placement answers have their own lists on Placement Results.
  assert.match(page, /items = reviewQueueItems\(\(await reviewQueue\(viewer\.userId\)\)\.filter\(\(attempt\) => !isPlacementQuestionId\(attempt\.questionId\)\)\)/);
  assert.match(page, /const awaiting = items\.filter\(\(item\) => item\.pending\)/);
  assert.match(page, /Awaiting review \(\{awaiting\.length\}\)/);
  const navData = code("src/components/nav/nav-data.tsx");
  assert.match(navData, /"pending-review": pending/);
  assert.match(navData, /"unread-feedback": unread/);
});
