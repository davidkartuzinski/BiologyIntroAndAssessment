"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ConsentError, recordAgreement } from "@/lib/auth/account-consents";
import { ApprovalError, withdrawAgreement } from "@/lib/auth/approvals";
import { parseAgreement } from "@/lib/auth/consent-rules";
import { WAITING_PATH } from "@/lib/auth/landing";
import { parseRole } from "@/lib/auth/roles";

/*
 * These run for accounts that are not approved yet, so they check sign-in only.
 * Both change the signed-in person's own record and nothing else.
 */

export type AgreementResult = { ok: boolean; message: string };

function failure(error: unknown): AgreementResult {
  if (error instanceof ConsentError || error instanceof ApprovalError) return { ok: false, message: error.message };
  console.error("[consents] unexpected error", error);
  return { ok: false, message: "Something went wrong. Please try again." };
}

export async function agreeAction(_previous: AgreementResult | null, form: FormData): Promise<AgreementResult> {
  const { userId } = await auth.protect();
  if (parseRole((await currentUser())?.publicMetadata)) return { ok: false, message: "This account is already approved." };
  const parsed = parseAgreement(form);
  if (!parsed.ok) return parsed;
  try {
    await recordAgreement(userId, parsed.agreement);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(WAITING_PATH);
  return { ok: true, message: "Saved." };
}

export async function withdrawAction(_previous: AgreementResult | null, form: FormData): Promise<AgreementResult> {
  const { userId } = await auth.protect();
  if (form.get("sure") !== "on") return { ok: false, message: "Tick the first box to show that you are the parent or guardian." };
  try {
    await withdrawAgreement(userId, form.get("delete") === "on");
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/", "layout");
  redirect(WAITING_PATH);
}
