"use server";

import { refresh } from "next/cache";
import type { LinkResult } from "@/app/coach/actions";
import { NotificationError, stopNotifications } from "@/lib/notifications/store";

/** The private link is the only key. It can switch emails off and nothing else. */
export async function stopNotificationsAction(token: string): Promise<LinkResult> {
  try {
    if (!(await stopNotifications(String(token)))) return { ok: false, message: "This link does not work. Check that you opened the whole link from the email." };
    refresh();
    return null;
  } catch (error) {
    if (error instanceof NotificationError) return { ok: false, message: error.message };
    console.error("[notifications] unexpected error", error);
    return { ok: false, message: "Something went wrong. Please try again." };
  }
}
