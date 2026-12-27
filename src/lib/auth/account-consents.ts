import "server-only";

import { consentOf, type AccountConsent, type Agreement, type ConsentRow } from "@/lib/auth/consent-rules";
import { createServiceClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { site } from "@/site/site";

/** Reads and adds rows in account_consents. Rows are never changed, so the history stays complete. */

export class ConsentError extends Error {}

const COLUMNS = "clerk_user_id, event, policy_version, guardian_name, guardian_email, deletion_requested, recorded_at";
const CHUNK = 50;
/** More changes than anyone needs. It stops one account from filling the table. */
const MAX_ROWS = 20;

function table() {
  if (!isSupabaseConfigured()) throw new ConsentError("The database is not connected.");
  return createServiceClient().from("account_consents");
}

function fail(what: string, message: string): never {
  console.error(`[consents] ${what} failed`, message);
  throw new ConsentError("The agreement could not be saved or read. Please try again.");
}

async function rowsOf(userIds: string[]) {
  const { data, error } = await table().select(COLUMNS).eq("site", site.id).in("clerk_user_id", userIds).order("id", { ascending: false });
  if (error) fail("read", error.message);
  return data as (ConsentRow & { clerk_user_id: string })[];
}

export async function getAccountConsent(userId: string): Promise<AccountConsent> {
  return consentOf(await rowsOf([userId]));
}

/** Asked in small groups, so the address stays short and no answer is cut off. */
export async function getAccountConsents(userIds: string[]): Promise<Map<string, AccountConsent>> {
  const groups = Array.from({ length: Math.ceil(userIds.length / CHUNK) }, (_, index) => userIds.slice(index * CHUNK, (index + 1) * CHUNK));
  const rows = (await Promise.all(groups.map(rowsOf))).flat();
  return new Map(userIds.map((id) => [id, consentOf(rows.filter((row) => row.clerk_user_id === id))]));
}

async function add(userId: string, row: Partial<ConsentRow> & Pick<ConsentRow, "event"> & { confirmed_by?: string }, version: number = site.policyVersion) {
  const { error } = await table().insert({ site: site.id, clerk_user_id: userId, policy_version: version, ...row });
  if (error) fail(row.event, error.message);
}

export async function recordAgreement(userId: string, agreement: Agreement) {
  if ((await rowsOf([userId])).length >= MAX_ROWS) throw new ConsentError("This answer has been changed too many times. Please contact us.");
  await add(userId, agreement.event === "adult" ? { event: "adult" } : { event: "parent", guardian_name: agreement.name, guardian_email: agreement.email });
}

/** The caller must already be checked as an Administrator. */
export async function recordParentCheck(administratorId: string, userId: string, version: number) {
  await add(userId, { event: "confirmed", confirmed_by: administratorId }, version);
}

export async function recordWithdrawal(userId: string, deletionRequested: boolean) {
  await add(userId, { event: "withdrawn", deletion_requested: deletionRequested });
}
