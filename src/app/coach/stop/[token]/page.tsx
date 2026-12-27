import { stopAction } from "@/app/coach/actions";
import { LinkButton } from "@/components/coaching/link-button";
import { stopView } from "@/lib/coaching/store";
import { site } from "@/site/site";

const H1 = "font-heading text-4xl font-medium tracking-tight";

/** "Don't email me again", for coaches and parents. The link works for good. */
export default async function StopPage({ params }: PageProps<"/coach/stop/[token]">) {
  const { token } = await params;
  const view = await stopView(token);
  if (!view) return <><h1 className={H1}>This link does not work</h1><p>Check that you opened the whole link from the email.</p></>;
  if (view.stopped) return <><h1 className={H1}>We won’t email you again</h1><p>No student can ask us to email you as a Live Coach, and we won’t ask you to approve one. If you change your mind, write to us.</p></>;
  return (
    <>
      <h1 className={H1}>Stop these emails?</h1>
      <p>We won’t send you any more emails about Live Coaches at {site.name}, whichever student asks. An open request will close.</p>
      <LinkButton action={stopAction.bind(null, token)} label="Don’t email me again" busy="Saving…" />
    </>
  );
}
