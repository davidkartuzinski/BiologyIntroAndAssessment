"use server";

import { revalidatePath } from "next/cache";
import { NEW_ROLES, type NewRole } from "@/lib/auth/approval-rules";
import { ApprovalError, changeRole } from "@/lib/auth/approvals";
import { getViewer } from "@/lib/auth/viewer";

export type RoleResult = { ok: boolean; message: string };

export async function changeRoleAction(_previous: RoleResult | null, form: FormData): Promise<RoleResult> {
  const viewer = await getViewer();
  if (!viewer.administrator) return { ok: false, message: "Only an administrator can change roles." };
  const userId = form.get("userId");
  const role = form.get("role") as NewRole;
  if (typeof userId !== "string" || !userId || !NEW_ROLES.includes(role)) return { ok: false, message: "Something was missing. Reload the page and try again." };
  try {
    await changeRole(viewer.userId, userId, role);
  } catch (error) {
    if (error instanceof ApprovalError) return { ok: false, message: error.message };
    console.error("[people] role change failed", error);
    return { ok: false, message: "The change could not be saved. Please try again." };
  }
  revalidatePath("/study", "layout");
  return { ok: true, message: "Saved." };
}
