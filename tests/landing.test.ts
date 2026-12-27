import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dashboardFor, homeRedirect } from "../src/lib/auth/landing.ts";
import { isFrontPageOnly } from "../src/lib/auth/preview.ts";
import { parseRole } from "../src/lib/auth/roles.ts";

/** Landing and redirect rules (2026-12-02): no signed-in home page; each person goes to their dashboard. */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("landing: a learner goes to the Student Dashboard, a reviewer to the Review Queue", () => {
  assert.equal(dashboardFor("learner"), "/study");
  assert.equal(dashboardFor("reviewer"), "/study/review");
  assert.equal(homeRedirect(true, "learner"), "/study");
  assert.equal(homeRedirect(true, "reviewer"), "/study/review");
});

test("landing: signed-out visitors stay on the home page", () => {
  assert.equal(homeRedirect(false, null), null);
  assert.match(read("src/app/page.tsx"), /<FrontPage \/>/);
  assert.match(read("src/site/front-page.tsx"), /<Show when="signed-out">[\s\S]*<SignUpButton>[\s\S]*<SignInButton>/);
});

test("landing: a signed-in visitor to the home page is redirected; the signed-in home view is gone", () => {
  const proxy = read("src/proxy.ts");
  assert.match(proxy, /if \(request\.nextUrl\.pathname !== "\/"\) return;/);
  assert.match(proxy, /const \{ userId \} = await auth\(\);\n  if \(!userId\) return;/);
  assert.match(proxy, /homeRedirect\(true, user \? parseRole\(user\.publicMetadata\) : null\)/);
  assert.match(proxy, /return NextResponse\.redirect\(new URL\(target, request\.url\)\)/);
  const page = read("src/app/page.tsx") + read("src/site/front-page.tsx");
  assert.doesNotMatch(page, /signed-in|Continue studying|UserButton/);
  // After sign-in or sign-up Clerk returns to "/", where the rule above applies.
  const layout = read("src/app/layout.tsx");
  assert.match(layout, /signInFallbackRedirectUrl="\/"/);
  assert.match(layout, /signUpFallbackRedirectUrl="\/"/);
  assert.doesNotMatch(read("src/app/study/page.tsx") + read("src/app/forbidden.tsx"), /href="\/"[^a-z]/);
});

test("landing: a signed-in account not yet approved (no role) goes to the waiting page", () => {
  // No role in Clerk public metadata (or an unknown one) is never treated as reviewer.
  assert.equal(parseRole({}), null);
  assert.equal(parseRole({ role: "admin" }), null);
  assert.equal(homeRedirect(true, null), "/waiting");
  assert.match(read("src/lib/auth/viewer.ts"), /if \(viewer\.role !== role\) forbidden\(\);/);
});

test("profile menu: Clerk's UserButton at the top right of the dashboard header; consent stays on Settings", () => {
  const layout = read("src/app/study/layout.tsx");
  assert.match(layout, /import \{ UserButton \} from "@clerk\/nextjs";/);
  assert.match(layout, /<div className="ml-auto flex items-center gap-3">\s*<TextSizeControl \/>[\s\S]*<UserButton \/>/);
  // Reviewer-access and AI consent are unchanged, on the learner's Settings page.
  assert.match(read("src/app/study/settings/page.tsx"), /<ConsentForm current=\{consents\} \/>/);
  // Role-based navigation unchanged.
  assert.match(read("src/components/nav/nav-config.ts"), /export function buildNav\(role: NavRole, hiddenIds: string\[\] = \[\]\): NavNode\[\]/);
});

test("only a preview without Clerk keys is limited to the front page", () => {
  assert.equal(isFrontPageOnly("preview", undefined), true);
  assert.equal(isFrontPageOnly("preview", ""), true);
  assert.equal(isFrontPageOnly("preview", "pk_test_x"), false);
  assert.equal(isFrontPageOnly("production", undefined), false);
  assert.equal(isFrontPageOnly(undefined, undefined), false);
});
