import Link from "next/link";
import { approveAction, refuseAction, withdrawApprovalAction } from "@/app/coach/actions";
import { LinkButton } from "@/components/coaching/link-button";
import { TopicGuide } from "@/components/coaching/topic-guide";
import { topicOf } from "@/lib/coaching/email.ts";
import { parentView } from "@/lib/coaching/store";

const H1 = "font-heading text-4xl font-medium tracking-tight";

/** Where a parent or guardian decides about a coach. Opened from a private link, without an account. */
export default async function ApproveCoachPage({ params }: PageProps<"/coach/approve/[token]">) {
  const { token } = await params;
  const view = await parentView(token);
  if (!view) return <><h1 className={H1}>This link does not work</h1><p>Check that you opened the whole link from the email.</p></>;
  const { studentName, coachName, activity } = view;
  const shows = activity.block.pattern === "perform-and-report";
  if (view.state !== "waiting_parent") {
    const [title, text] = view.approved
      ? [`You approved ${coachName}`, `${studentName} can ask ${coachName} for help with lessons. Each time, ${coachName} first has to say yes to more emails.`]
      : view.state === "expired"
        ? ["This link has run out", `Nothing was sent to ${coachName}. ${studentName} can ask again.`]
        : [`${coachName} is not approved`, `We don’t email ${coachName} for ${studentName}. If ${studentName} asks for this person again, we will ask you again.`];
    return (
      <>
        <h1 className={H1}>{title}</h1>
        <p>{text}</p>
        {view.approved ? <LinkButton action={withdrawApprovalAction.bind(null, token)} label="Take back my approval" busy="Saving…" variant="outline" /> : null}
      </>
    );
  }
  return (
    <>
      <div className="space-y-3">
        <h1 className={H1}>May {coachName} be {studentName}’s Live Coach?</h1>
        <p>{studentName} would like to {shows ? "show a skill to" : "explain something to"} a real person, for the lesson “{activity.lessonTitle}”: {topicOf(activity.block)}.</p>
      </div>
      <dl className="grid gap-x-6 gap-y-2 rounded-xl border border-border p-4 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Name</dt><dd>{coachName}</dd>
        <dt className="font-semibold">Email address</dt><dd className="break-all">{view.coachEmail}</dd>
      </dl>
      <div className="space-y-2">
        <h2 className="font-heading text-2xl font-medium">What happens if you approve</h2>
        <ul className="list-disc space-y-1.5 pl-6">
          <li>{coachName} gets one email with the name {studentName}, the lesson and how to help.</li>
          <li>{coachName} can write notes, which {studentName} reads on the site.</li>
          <li>{coachName} gets no other details about {studentName} from us.</li>
          <li>You can take your approval back here at any time.</li>
        </ul>
        <p>Please approve only someone you know and trust.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <LinkButton action={approveAction.bind(null, token)} label={`Yes, email ${coachName}`} busy="Sending…" />
        <LinkButton action={refuseAction.bind(null, token)} label="No, don’t send it" busy="Saving…" variant="outline" />
      </div>
      <details className="rounded-xl border border-border p-4">
        <summary className="min-h-11 cursor-pointer content-center font-semibold">See what {coachName} will be told about the topic</summary>
        <div className="pt-3"><TopicGuide activity={activity} knowsTopic={view.knowsTopic} /></div>
      </details>
      <Link href={`/coach/stop/${token}`} prefetch={false} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-primary">Don’t email me again</Link>
    </>
  );
}
