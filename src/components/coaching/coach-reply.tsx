import type { OwnInvitation } from "@/lib/coaching/store";

/** A Live Coach's reply, for the student and the teacher. It is not a grade. */
export function CoachReplyCard({ name, reply }: { name: string; reply: NonNullable<OwnInvitation["reply"]> }) {
  return (
    <div className="space-y-2 rounded-xl bg-feedback-surface p-4">
      <p className="font-semibold text-feedback">{reply.outcome === "understood" ? "It went well" : "A little more study would help"}</p>
      {reply.notes ? <blockquote className="font-serif whitespace-pre-wrap">{reply.notes}</blockquote> : null}
      <p className="text-sm text-muted-foreground">
        {name}, <time dateTime={reply.at} suppressHydrationWarning>{new Date(reply.at).toLocaleDateString()}</time>
        {reply.listenAgain ? ". Happy to do this one again." : ""}
      </p>
    </div>
  );
}
