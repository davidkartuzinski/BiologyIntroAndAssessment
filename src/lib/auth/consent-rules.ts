/**
 * Pure rules for who agreed to the privacy page and terms (migration 0014).
 * Every account needs an answer before it can be approved: the holder is 18 or
 * older, or a parent or guardian agreed. Nothing about the child is asked.
 */

export type ConsentEvent = "adult" | "parent" | "confirmed" | "withdrawn";

export type ConsentRow = {
  event: ConsentEvent;
  policy_version: number;
  guardian_name: string | null;
  guardian_email: string | null;
  deletion_requested: boolean;
  recorded_at: string;
};

export type Guardian = { name: string; email: string };

export type AccountConsent = {
  status: "none" | ConsentEvent;
  /** The parent or guardian, for "parent", "confirmed" and "withdrawn". */
  guardian: Guardian | null;
  /** When the person agreed, or when they withdrew. */
  at: string | null;
  /** The version of the privacy page and terms they agreed to. */
  version: number | null;
  deletionRequested: boolean;
  /** The account now says "18 or older", but a parent or guardian answered for it before. Worth a second look. */
  changedToAdult: boolean;
};

export const NO_CONSENT: AccountConsent = { status: "none", guardian: null, at: null, version: null, deletionRequested: false, changedToAdult: false };

/** Rows of one account, newest first. */
export function consentOf(rows: ConsentRow[]): AccountConsent {
  const [latest] = rows;
  if (!latest) return NO_CONSENT;
  const parent = latest.event === "adult" ? undefined : rows.find((row) => row.event === "parent");
  const agreed = latest.event === "confirmed" ? parent : latest;
  return {
    status: latest.event,
    guardian: parent ? { name: parent.guardian_name ?? "", email: parent.guardian_email ?? "" } : null,
    at: agreed?.recorded_at ?? null,
    version: agreed?.policy_version ?? null,
    deletionRequested: latest.deletion_requested,
    changedToAdult: latest.event === "adult" && rows.some((row) => row.event === "parent"),
  };
}

/** True when the agreement stands and is for the privacy page and terms as they are now. */
export function hasAgreed(consent: AccountConsent, currentVersion: number): boolean {
  return consent.status !== "none" && consent.status !== "withdrawn" && consent.version === currentVersion;
}

/**
 * Why an account cannot be approved, or null when it can. checkedWith is the
 * parent's email address the Administrator ticked, so a check of one address
 * never counts for an answer that was changed in the meantime.
 */
export function consentProblem(consent: AccountConsent, currentVersion: number, checkedWith: string | null): string | null {
  if (consent.status === "none") return "This person has not said whether they are 18 or older, so they cannot be approved yet. They are asked when they sign in.";
  if (consent.status === "withdrawn") return "The parent or guardian withdrew their agreement, so this account cannot be approved.";
  if (!hasAgreed(consent, currentVersion)) return "The privacy page has changed since this person agreed. They are asked again when they sign in.";
  if (consent.status === "parent" && checkedWith !== consent.guardian?.email) return "Check with the parent or guardian first, then tick the box to say that they agreed.";
  return null;
}

export type Agreement = { event: "adult" } | ({ event: "parent" } & Guardian);

/** Reads the form on the waiting page. */
export function parseAgreement(form: { get(name: string): unknown }): { ok: true; agreement: Agreement } | { ok: false; message: string } {
  const who = form.get("who");
  if (who !== "adult" && who !== "parent") return { ok: false, message: "Choose who this account is for." };
  if (form.get("agree") !== "on") return { ok: false, message: "Tick the box to agree. The account cannot be approved without it." };
  if (who === "adult") return { ok: true, agreement: { event: "adult" } };
  const text = (name: string) => String(form.get(name) ?? "").replace(/\s+/g, " ").trim();
  const name = text("guardianName");
  const email = text("guardianEmail");
  if (name.length < 2 || name.length > 120) return { ok: false, message: "Type your own full name." };
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Type your own email address, such as name@example.com." };
  return { ok: true, agreement: { event: "parent", name, email } };
}
