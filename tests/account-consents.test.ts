import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { approvalOf, WITHDRAWN_METADATA } from "../src/lib/auth/approval-rules.ts";
import { consentOf, consentProblem, hasAgreed, NO_CONSENT, parseAgreement, type ConsentEvent, type ConsentRow } from "../src/lib/auth/consent-rules.ts";
import { readContact } from "../src/lib/contact.ts";
import { site } from "../src/site/site.ts";

/** Agreement before approval (2026-12-27): nobody under 18 is approved without a parent or guardian. */

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const EMAIL = "parent@example.com";
const row = (event: ConsentEvent, extra: Partial<ConsentRow> = {}): ConsentRow => ({
  event, policy_version: 2, recorded_at: "2026-12-27T10:00:00Z", deletion_requested: false,
  guardian_name: event === "parent" ? "A Parent" : null, guardian_email: event === "parent" ? EMAIL : null, ...extra,
});

test("agreement: with no answer, or one taken back, nobody can be approved", () => {
  assert.match(consentProblem(NO_CONSENT, 2, EMAIL) ?? "", /has not said/);
  assert.match(consentProblem(consentOf([row("withdrawn"), row("confirmed"), row("parent")]), 2, EMAIL) ?? "", /withdrew/);
  assert.equal(consentProblem(consentOf([row("adult")]), 2, null), null);
});

test("agreement: a parent's agreement also needs the Administrator's check of that same address", () => {
  const consent = consentOf([row("parent")]);
  assert.match(consentProblem(consent, 2, null) ?? "", /Check with the parent/);
  assert.match(consentProblem(consent, 2, "earlier@example.com") ?? "", /Check with the parent/);
  assert.equal(consentProblem(consent, 2, EMAIL), null);
  assert.equal(consentProblem(consentOf([row("confirmed"), row("parent")]), 2, null), null);
});

test("agreement: a new version of the privacy page has to be agreed to again", () => {
  for (const rows of [[row("adult")], [row("parent")], [row("confirmed", { policy_version: 3 }), row("parent")]]) {
    assert.equal(hasAgreed(consentOf(rows), 3), false);
    assert.match(consentProblem(consentOf(rows), 3, EMAIL) ?? "", /has changed/);
  }
});

test("agreement: the record says who agreed, when, and whether deletion was asked for", () => {
  const consent = consentOf([row("withdrawn", { deletion_requested: true, recorded_at: "2027-01-02T00:00:00Z" }), row("parent")]);
  assert.deepEqual(consent.guardian, { name: "A Parent", email: EMAIL });
  assert.deepEqual([consent.at, consent.deletionRequested], ["2027-01-02T00:00:00Z", true]);
  assert.equal(consentOf([row("confirmed", { recorded_at: "2027-01-02T00:00:00Z" }), row("parent")]).at, "2026-12-27T10:00:00Z");
  assert.equal(consentOf([row("adult"), row("parent")]).changedToAdult, true);
  assert.equal(consentOf([row("adult")]).changedToAdult, false);
});

test("agreement: the form needs a choice, a tick, and for a child the parent's own name and address", () => {
  const parse = (values: Record<string, string>) => parseAgreement(new Map(Object.entries(values)));
  const parent = { who: "parent", agree: "on", guardianName: "  A   Parent ", guardianEmail: ` ${EMAIL} ` };
  assert.deepEqual(parse(parent), { ok: true, agreement: { event: "parent", name: "A Parent", email: EMAIL } });
  assert.deepEqual(parse({ ...parent, who: "adult" }), { ok: true, agreement: { event: "adult" } });
  for (const wrong of [{ who: "" }, { who: "confirmed" }, { agree: "" }, { guardianName: "" }, { guardianEmail: "no" }, { guardianEmail: "a b@example.com" }]) {
    assert.equal(parse({ ...parent, ...wrong }).ok, false, JSON.stringify(wrong));
  }
});

test("agreement: withdrawing closes the account at once and puts it back on the waiting list", () => {
  assert.equal(WITHDRAWN_METADATA.role, null);
  assert.equal(approvalOf(WITHDRAWN_METADATA), "waiting");
});

test("agreement: approval is refused on the server before anything is changed", () => {
  const source = read("src/lib/auth/approvals.ts");
  const decide = source.slice(source.indexOf("export async function decideSignUp("), source.indexOf("export async function withdrawAgreement("));
  const refused = decide.indexOf("if (problem) throw");
  assert.ok(refused > 0);
  for (const change of ["await recordParentCheck(", "await linkStudent(", "await users.updateUserMetadata("]) assert.ok(decide.indexOf(change) > refused, change);
});

test("contact: the address can be put together, and is written out nowhere in the code", () => {
  const address = readContact(site.contact);
  assert.match(address, /^[a-z]+@[a-z]+\.[a-z]+$/);
  for (const folder of ["src", "tests", "guides", "supabase"]) {
    const root = fileURLToPath(new URL(`../${folder}/`, import.meta.url));
    for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
      if (file.isFile()) assert.ok(!readFileSync(`${file.parentPath}/${file.name}`, "utf8").includes(address), file.name);
    }
  }
});
