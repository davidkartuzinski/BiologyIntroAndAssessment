"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/auth/viewer";
import { readChoices } from "@/lib/notifications/rules.ts";
import { NotificationError, ownNotifications, saveNotifications } from "@/lib/notifications/store";

export type NotificationResult = { ok: boolean; message: string };

/** The notice is on screen. From now on this person can be emailed. */
export async function toldAction(): Promise<void> {
  const viewer = await getViewer();
  try {
    const own = await ownNotifications();
    if (own && !own.told) await saveNotifications(viewer.userId, own.role, {});
  } catch (error) {
    if (!(error instanceof NotificationError)) console.error("[notifications] notice not recorded", error);
  }
}

export async function saveNotificationsAction(_previous: NotificationResult | null, form: FormData): Promise<NotificationResult> {
  const viewer = await getViewer();
  try {
    const own = await ownNotifications();
    if (!own) return { ok: false, message: "Email notifications are switched off at the moment." };
    await saveNotifications(viewer.userId, own.role, readChoices(own.role, form));
    refresh();
    return { ok: true, message: "Email settings saved." };
  } catch (error) {
    if (error instanceof NotificationError) return { ok: false, message: error.message };
    console.error("[notifications] unexpected error", error);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}
