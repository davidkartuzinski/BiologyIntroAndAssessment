import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { TEACHING_PATTERNS } from "../src/content/teaching-patterns/schema.ts";
import { patternExamples } from "../src/site/pattern-examples.ts";
import { fileURLToPath } from "node:url";
import { approvalOf, canDecide, metadataFor, metadataForRole, NEW_ROLES, roleChangeProblem } from "../src/lib/auth/approval-rules.ts";
import { accountRole, parseAdministrator, parseRole } from "../src/lib/auth/roles.ts";
import { buildNav } from "../src/components/nav/nav-config.ts";

/** Approval (2026-12-27): nobody reads any content before the Administrator gives their account a role. */

const app = fileURLToPath(new URL("../src/app/", import.meta.url));
const files = (readdirSync(app, { recursive: true }) as string[]).map((file) => file.replaceAll("\\", "/"));
const read = (file: string) => readFileSync(app + file, "utf8");

test("approval: the shared check sends an account with no role to the waiting page", () => {
  const viewer = readFileSync(new URL("../src/lib/auth/viewer.ts", import.meta.url), "utf8");
  assert.match(viewer, /await auth\.protect\(\);[\s\S]*if \(!role\) redirect\(WAITING_PATH\);\s*return \{ userId, role, administrator: parseAdministrator\(user\?\.publicMetadata\) \};/);
});

test("approval: every study page runs the shared check before anything else", () => {
  const pages = files.filter((file) => /^study\/(.*\/)?page\.tsx$/.test(file));
  assert.ok(pages.length > 15);
  for (const page of pages) {
    const body = read(page).split(/export default async function[^\n]*\n(?:\}[^\n]*\n)?/)[1] ?? "";
    const firstAwait = /await\s+([\w.]+)\(/.exec(body)?.[1];
    assert.ok(["getViewer", "requireRole", "requireAdministrator", "requireSubject"].includes(firstAwait ?? ""), `${page} must start with getViewer, requireRole, requireAdministrator or requireSubject (found ${firstAwait})`);
    assert.doesNotMatch(read(page), /auth\.protect/, `${page} must not rely on sign-in alone`);
    // Metadata runs separately from the page, so content must not be used in it unchecked.
    assert.doesNotMatch(read(page), /generateMetadata/, `${page} must not build its title from content`);
  }
});

test("approval: every signed-in API route reads the role, not only the session", () => {
  for (const route of files.filter((file) => /^api\/.*route\.ts$/.test(file) && !file.startsWith("api/v1/") && file !== "api/notifications/route.ts")) assert.match(read(route), /parseRole\(/, route);
});

test("approval: an account with no role sees no study menu", () => {
  assert.deepEqual(buildNav(null), []);
});

test("sign-ups: an account is waiting until it has a known role, and declined only when marked so", () => {
  assert.equal(approvalOf({}), "waiting");
  assert.equal(approvalOf(undefined), "waiting");
  assert.equal(approvalOf({ role: "admin" }), "waiting");
  assert.equal(approvalOf({ approval: "declined" }), "declined");
  assert.equal(approvalOf({ role: "learner", approval: "declined" }), "approved");
});

test("sign-ups: approving only ever makes a student, and people who already have a role cannot be changed here", () => {
  assert.deepEqual(metadataFor("approve"), { role: "learner", approval: null });
  assert.deepEqual(metadataFor("decline"), { role: null, approval: "declined" });
  assert.equal(canDecide({}), true);
  assert.equal(canDecide({ approval: "declined" }), true);
  assert.equal(canDecide({ role: "reviewer" }), false);
  assert.equal(canDecide({ role: "learner" }), false);
});

test("sign-ups: the action checks the Administrator role on the server before anything changes", () => {
  for (const [file, change] of [["sign-ups", "await decideSignUp("], ["people", "await changeRole("]]) {
    const action = read(`study/admin/${file}/actions.ts`);
    assert.ok(action.indexOf("if (!viewer.administrator) return") > 0, file);
    assert.ok(action.indexOf("if (!viewer.administrator) return") < action.indexOf(change), file);
  }
});

test("front page: visitors are shown titles and questions only, never lesson content", () => {
  for (const file of ["front-page.tsx", "site.ts", "figures.tsx", "legal.tsx", "pattern-examples.ts", "pattern-explorer.tsx"]) {
    const source = readFileSync(new URL(`../src/site/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /from "@\/(content|lib\/(content|placement|glossary))/, file);
  }
});

test("front page: every Teaching Pattern has one example, under its real name", () => {
  const names = Object.values(TEACHING_PATTERNS).map((pattern) => pattern.name).sort();
  assert.deepEqual(patternExamples.map((example) => example.name).sort(), names);
});

test("roles: an Administrator is a reviewer with the exact extra key, and nothing else counts", () => {
  assert.equal(parseAdministrator({ role: "reviewer", administrator: true }), true);
  assert.equal(parseRole({ role: "reviewer", administrator: true }), "reviewer"); // an older version of the site still sees a reviewer
  for (const value of [undefined, {}, { role: "reviewer" }, { role: "learner", administrator: true }, { administrator: true }, { role: "reviewer", administrator: "true" }, { role: "administrator" }]) {
    assert.equal(parseAdministrator(value), false, JSON.stringify(value));
  }
});

test("roles: each choice on the People page gives exactly that role, whatever the account had before", () => {
  const merge = (before: object, change: object) => Object.fromEntries(Object.entries({ ...before, ...change }).filter(([, value]) => value !== null));
  for (const before of [{ role: "learner" }, { role: "reviewer" }, { role: "reviewer", administrator: true }]) {
    for (const role of NEW_ROLES) assert.equal(accountRole(merge(before, metadataForRole(role))), role === "none" ? null : role);
  }
  assert.equal(approvalOf(merge({ role: "reviewer", administrator: true }, metadataForRole("none"))), "declined");
});

test("roles: nobody changes their own role, and an account waiting for approval goes through Sign-ups", () => {
  const administrator = { role: "reviewer", administrator: true };
  assert.match(roleChangeProblem({ administratorId: "a", userId: "a", current: administrator }) ?? "", /your own role/);
  assert.match(roleChangeProblem({ administratorId: "a", userId: "b", current: {} }) ?? "", /not been approved/);
  assert.equal(roleChangeProblem({ administratorId: "a", userId: "b", current: administrator }), null);
});

test("roles: lesson drafts, access keys, guide downloads and the export are for an Administrator on the server", () => {
  assert.match(read("study/lesson-actions.ts"), /if \(!viewer\.administrator\) throw/);
  for (const route of ["export", "guides/[name]"]) assert.match(read(`api/review/${route}/route.ts`), /!parseAdministrator\(metadata\)\) return/, route);
});
