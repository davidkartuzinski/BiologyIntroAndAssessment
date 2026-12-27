import Link from "next/link";
import { declineAction } from "@/app/coach/actions";
import { LinkButton } from "@/components/coaching/link-button";
import { ReplyForm } from "@/components/coaching/reply-form";
import { TopicGuide } from "@/components/coaching/topic-guide";
import { Button } from "@/components/ui/button";
import { topicOf } from "@/lib/coaching/email.ts";
import type { InvitationState } from "@/lib/coaching/rules.ts";
import { coachView } from "@/lib/coaching/store";
import { site } from "@/site/site";

const H1 = "font-heading text-4xl font-medium tracking-tight";
const LINK = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-primary";

function closed(state: InvitationState, studentName: string): [title: string, text: string] {
  if (state === "answered") return ["Thank you for coaching", `Your reply is saved. ${studentName} can read it now.`];
  if (state === "declined") return ["No problem", `We’ll let ${studentName} know that you can’t help this time.`];
  if (state === "stopped") return ["We won’t email you again", "This request is closed, and your address has been removed."];
  if (state === "expired") return ["This link has run out", `It worked for 30 days. ${studentName} can still talk to you about the lesson.`];
  return ["This request is closed", `${studentName} no longer needs a reply. Thank you for being willing to help.`];
}

/** Where a Live Coach says how it went. Opened from a private link, without an account. */
export default async function CoachReplyPage({ params }: PageProps<"/coach/reply/[token]">) {
  const { token } = await params;
  const view = await coachView(token);
  if (!view) return <><h1 className={H1}>This link does not work</h1><p>Check that you opened the whole link from the email.</p></>;
  const { activity, studentName } = view;
  const stop = <Link href={`/coach/stop/${token}`} prefetch={false} className={`${LINK} text-sm text-muted-foreground`}>Don’t email me again</Link>;
  if (!activity) {
    const [title, text] = closed(view.state, studentName);
    return (
      <>
        <h1 className={H1}>{title}</h1>
        <p>{text}</p>
        {view.state === "answered" ? (
          <section className="space-y-3 border-t border-border pt-6">
            <h2 className="font-heading text-2xl font-medium">Curious yourself?</h2>
            <p>{site.name} is for anyone who wants to understand a subject, at any age.</p>
            <Button asChild variant="outline"><Link href="/">See what you can learn</Link></Button>
          </section>
        ) : null}
        {view.state === "stopped" ? null : stop}
      </>
    );
  }
  const shows = activity.block.pattern === "perform-and-report";
  return (
    <>
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Live Coach for “{activity.lessonTitle}”</p>
        <h1 className={H1}>{topicOf(activity.block)}</h1>
        <p>Hello {view.coachName}. {shows ? `Watch ${studentName} do this` : `Let ${studentName} explain this to you`}, then come back here and say how it went. You are coaching, not marking: there is no pass or fail.</p>
      </div>
      <details className="rounded-xl border border-border p-4">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">{shows ? "What to look for" : "About the topic"}</summary>
        <div className="space-y-6 pt-3">
          <TopicGuide activity={activity} knowsTopic={view.knowsTopic} />
          {activity.guidance ? (
            <details className="border-t border-border pt-2">
              <summary className="min-h-11 cursor-pointer content-center font-semibold">{view.knowsTopic ? "Read it in simple terms" : "I know this topic already"}</summary>
              <div className="space-y-2 pt-2">{(view.knowsTopic ? activity.guidance.simpleExplanation : activity.guidance.expertExplanation).map((paragraph, index) => <p key={index} className="font-serif whitespace-pre-line">{paragraph}</p>)}</div>
            </details>
          ) : null}
        </div>
      </details>
      <ReplyForm token={token} studentName={studentName} shows={shows} />
      <section className="space-y-3 border-t border-border pt-6">
        <LinkButton action={declineAction.bind(null, token)} label="I can’t help this time" busy="Saving…" variant="outline" />
        {stop}
      </section>
    </>
  );
}
