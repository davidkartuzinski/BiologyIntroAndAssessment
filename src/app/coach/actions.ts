"use server";

import { refresh } from "next/cache";
import { parseReply } from "@/lib/coaching/rules.ts";
import { approveCoach, CoachError, ConsentError, declineInvitation, refuseCoach, saveReply, stopEmails, withdrawApproval } from "@/lib/coaching/store";

/*
 * For coaches and parents, who have no account. The private link is the only
 * key, and each action reads it again. Nothing here happens when a page is only
 * opened, because mail programs open links by themselves to check them.
 */

export type LinkResult = { ok: boolean; message: string } | null;

async function run(work: () => Promise<unknown>): Promise<LinkResult> {
  try {
    await work();
    refresh();
    return null;
  } catch (error) {
    if (error instanceof CoachError || error instanceof ConsentError) return { ok: false, message: error.message };
    console.error("[live coach] unexpected error", error);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}

export async function replyAction(token: string, _previous: LinkResult, form: FormData): Promise<LinkResult> {
  const parsed = parseReply(form);
  if (!parsed.ok) return parsed;
  return run(() => saveReply(String(token), parsed.reply));
}

export async function declineAction(token: string): Promise<LinkResult> {
  return run(() => declineInvitation(String(token)));
}

export async function approveAction(token: string): Promise<LinkResult> {
  return run(() => approveCoach(String(token)));
}

export async function refuseAction(token: string): Promise<LinkResult> {
  return run(() => refuseCoach(String(token)));
}

export async function withdrawApprovalAction(token: string): Promise<LinkResult> {
  return run(() => withdrawApproval(String(token)));
}

export async function stopAction(token: string): Promise<LinkResult> {
  return run(async () => {
    if (!(await stopEmails(String(token)))) throw new CoachError("This link does not work. Check that you opened the whole link from the email.");
  });
}
