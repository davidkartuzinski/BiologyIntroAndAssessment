"use server";

import { revalidatePath } from "next/cache";
import { ApprovalError, decideSignUp } from "@/lib/auth/approvals";
import { getViewer } from "@/lib/auth/viewer";

export type DecisionResult = { ok: boolean; message: string };

export async function decideSignUpAction(_previous: DecisionResult | null, form: FormData): Promise<DecisionResult> {
  const viewer = await getViewer();
  if (!viewer.administrator) return { ok: false, message: "Only an administrator can approve accounts." };
  const userId = form.get("userId");
  const decision = form.get("decision");
  const checkedWith = form.get("checkedWith");
  if (typeof userId !== "string" || !userId || (decision !== "approve" && decision !== "decline")) return { ok: false, message: "Something was missing. Reload the page and try again." };
  try {
    await decideSignUp(viewer.userId, userId, decision, typeof checkedWith === "string" ? checkedWith : null);
  } catch (error) {
    if (error instanceof ApprovalError) return { ok: false, message: error.message };
    console.error("[approvals] decision failed", error);
    return { ok: false, message: "The decision could not be saved. Please try again." };
  }
  revalidatePath("/study", "layout");
  return { ok: true, message: decision === "approve" ? "Approved." : "Declined." };
}
