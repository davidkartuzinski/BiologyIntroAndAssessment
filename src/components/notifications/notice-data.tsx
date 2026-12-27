import { Notice } from "@/components/notifications/notice";
import { KIND_TEXT, kindsFor } from "@/lib/notifications/rules.ts";
import { ownNotifications } from "@/lib/notifications/store";

/** Shows the notice to someone who has not been told yet, or whose role has changed since. */
export async function NotificationNotice() {
  const own = await ownNotifications().catch(() => null);
  if (!own || own.stopped) return null;
  // Someone who switched every email off is not asked again.
  const due = !own.told && kindsFor(own.role).some((kind) => own.choices[kind]);
  return <Notice due={due} address={own.address} about={kindsFor(own.role).map((kind) => KIND_TEXT[kind].title)} />;
}
