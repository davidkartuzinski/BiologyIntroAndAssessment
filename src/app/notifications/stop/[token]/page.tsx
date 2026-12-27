import Link from "next/link";
import { stopNotificationsAction } from "@/app/notifications/actions";
import { LinkButton } from "@/components/coaching/link-button";
import { stopView } from "@/lib/notifications/store";
import { site } from "@/site/site";

const H1 = "font-heading text-4xl font-medium tracking-tight";
const settings = <Link href="/study/settings#email" className="font-medium text-primary underline underline-offset-4">Settings</Link>;

/** "Stop these emails", from a notification. Opening the page changes nothing, because mail programs open links to check them. */
export default async function StopNotificationsPage({ params }: PageProps<"/notifications/stop/[token]">) {
  const { token } = await params;
  const view = await stopView(token);
  if (!view) return <><h1 className={H1}>This link does not work</h1><p>Check that you opened the whole link from the email.</p></>;
  if (view.stopped) return <><h1 className={H1}>These emails are off</h1><p>News still waits for you on {site.name}. To switch emails on again, sign in and open {settings}.</p></>;
  return (
    <>
      <h1 className={H1}>Stop these emails?</h1>
      <p>We won’t email this account any more when something is waiting at {site.name}. To stop only some of them, sign in and open {settings}.</p>
      <LinkButton action={stopNotificationsAction.bind(null, token)} label="Stop these emails" busy="Saving…" />
    </>
  );
}
