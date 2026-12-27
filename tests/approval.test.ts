import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { approvalOf, canDecide, metadataFor } from "../src/lib/auth/approval-rules.ts";
import { buildNav } from "../src/components/nav/nav-config.ts";

/** Approval (2026-12-27): nobody reads any content before the Administrator gives their account a role. */

const app = fileURLToPath(new URL("../src/app/", import.meta.url));
const files = (readdirSync(app, { recursive: true }) as string[]).map((file) => file.replaceAll("\\", "/"));
const read = (file: string) => readFileSync(app + file, "utf8");

test("approval: the shared check sends an account with no role to the waiting page", () => {
  const viewer = readFileSync(new URL("../src/lib/auth/viewer.ts", import.meta.url), "utf8");
  assert.match(viewer, /await auth\.protect\(\);[\s\S]*if \(!role\) redirect\(WAITING_PATH\);\s*return \{ userId, role \};/);
});

test("approval: every study page runs the shared check before anything else", () => {
  const pages = files.filter((file) => /^study\/(.*\/)?page\.tsx$/.test(file));
  assert.ok(pages.length > 15);
  for (const page of pages) {
    const body = read(page).split(/export default async function[^\n]*\n(?:\}[^\n]*\n)?/)[1] ?? "";
    const firstAwait = /await\s+([\w.]+)\(/.exec(body)?.[1];
    assert.ok(firstAwait === "getViewer" || firstAwait === "requireRole", `${page} must start with getViewer or requireRole (found ${firstAwait})`);
    assert.doesNotMatch(read(page), /auth\.protect/, `${page} must not rely on sign-in alone`);
    // Metadata runs separately from the page, so content must not be used in it unchecked.
    assert.doesNotMatch(read(page), /generateMetadata/, `${page} must not build its title from content`);
  }
});

test("approval: every signed-in API route reads the role, not only the session", () => {
  for (const route of files.filter((file) => /^api\/.*route\.ts$/.test(file) && !file.startsWith("api/v1/"))) assert.match(read(route), /parseRole\(/, route);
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
  const action = read("study/admin/sign-ups/actions.ts");
  assert.ok(action.indexOf('viewer.role !== "reviewer"') > 0);
  assert.ok(action.indexOf('viewer.role !== "reviewer"') < action.indexOf("await decideSignUp("));
});

test("front page: visitors are shown titles and questions only, never lesson content", () => {
  for (const file of ["front-page.tsx", "site.ts", "figures.tsx"]) {
    const source = readFileSync(new URL(`../src/site/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /from "@\/(content|lib\/(content|placement|glossary))/, file);
  }
});
