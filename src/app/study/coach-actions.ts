"use server";

import { currentUser } from "@clerk/nextjs/server";
import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { cancelInvitation, CoachError, ConsentError, inviteCoach, sendDeliveryTest } from "@/lib/coaching/store";

export type CoachResult = { ok: true } | { ok: false; message: string };

function failure(error: unknown): CoachResult {
  // Some refusals change what the page should show.
  refresh();
  if (error instanceof CoachError || error instanceof ConsentError) return { ok: false, message: error.message };
  console.error("[live coach] unexpected error", error);
  return { ok: false, message: "Something went wrong. Please try again." };
}

export async function inviteCoachAction(place: { subject: string; lessonId: string; version: number; blockId: string }, form: FormData): Promise<CoachResult> {
  const viewer = await getViewer();
  if (viewer.role !== "learner") return { ok: false, message: "Only a student account can ask a Live Coach." };
  try {
    const own = (await currentUser())?.emailAddresses.map((address) => address.emailAddress) ?? [];
    await inviteCoach(viewer.userId, own, {
      subject: String(place.subject), lessonId: String(place.lessonId), version: Number(place.version), blockId: String(place.blockId),
      studentName: form.get("studentName"), coachName: form.get("coachName"), coachEmail: form.get("coachEmail"),
      knowsTopic: form.get("knowsTopic") === "yes", adult: form.get("adult") === "on",
    });
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function cancelCoachAction(id: string): Promise<CoachResult> {
  const viewer = await getViewer();
  if (viewer.role !== "learner") return { ok: false, message: "Only a student account can cancel this." };
  try {
    await cancelInvitation(viewer.userId, String(id));
    refresh();
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/** Takes no address: it only ever writes to the ones listed in LIVE_COACH_EMAILS. */
export async function deliveryTestAction(): Promise<CoachResult> {
  const viewer = await getViewer();
  if (!viewer.administrator) return { ok: false, message: "Only an administrator can send a test email." };
  try {
    await sendDeliveryTest();
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}
