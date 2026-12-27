import { handleSchedule } from "@vercel/schedules";
import { runNotifications } from "@/lib/notifications/run";

/** Private: vercel.json makes this a scheduled function with no public address, so only Vercel's clock can call it. */
export const maxDuration = 60;

export const POST = handleSchedule(async () => {
  console.log("[notifications]", JSON.stringify(await runNotifications()));
});
