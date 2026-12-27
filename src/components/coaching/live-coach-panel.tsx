"use client";

import Link from "next/link";
import { useId, useState, useTransition, type FormEvent } from "react";
import { cancelCoachAction, inviteCoachAction, type CoachResult } from "@/app/study/coach-actions";
import { CoachReplyCard } from "@/components/coaching/coach-reply";
import { FreshOnShow } from "@/components/fresh-on-show";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Coaching, OwnInvitation } from "@/lib/coaching/store";

type Place = { subject: string; lessonId: string; version: number; blockId: string };

/** Why an earlier request ended without a reply. */
const ENDED: Partial<Record<OwnInvitation["state"], (name: string) => string>> = {
  refused: () => "Your parent or guardian didn’t approve this coach. Talk to them, or ask someone else.",
  failed: (name) => `The email to ${name} could not be sent. Check the address, then try again.`,
  declined: (name) => `${name} can’t help this time. You can ask someone else.`,
  stopped: (name) => `${name} can’t be emailed from this site. You can ask someone else.`,
  expired: (name) => `The request to ${name} ran out without an answer. You can ask someone else.`,
};

/** Under an activity that is done with a real person: ask a Live Coach, and read their reply. */
export function LiveCoachPanel({ place, shows, studentName, coaching }: { place: Place; shows: boolean; studentName: string; coaching: Omit<Coaching, "blocks"> & { invitation?: OwnInvitation } }) {
  const id = useId();
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { invitation, open, account } = coaching;
  const run = (work: () => Promise<CoachResult>) => startTransition(async () => {
    const result = await work().catch(() => ({ ok: false, message: "Something went wrong. Please try again." }) as const);
    setProblem(result.ok ? null : result.message);
  });
  const waiting = invitation && (invitation.state === "waiting_parent" || invitation.state === "sending" || invitation.state === "sent");
  const verb = shows ? "show it to" : "explain it to";

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => inviteCoachAction(place, form));
  }

  const form = (
    <form onSubmit={send} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5"><span className="font-semibold">Your first name</span><Input name="studentName" required maxLength={40} defaultValue={studentName} autoComplete="given-name" /></label>
        <label className="space-y-1.5"><span className="font-semibold">Your coach’s name</span><Input name="coachName" required maxLength={40} defaultValue={invitation?.reply ? invitation.coachName : ""} autoComplete="off" /></label>
      </div>
      <label className="block space-y-1.5"><span className="font-semibold">Your coach’s email address</span><Input name="coachEmail" type="email" required maxLength={254} defaultValue={invitation?.reply ? (invitation.coachEmail ?? "") : ""} autoComplete="off" /></label>
      <fieldset>
        <legend className="mb-1 font-semibold">Does your coach know this topic already?</legend>
        <div className="flex flex-wrap gap-x-6">
          {[["no", "No, or I’m not sure"], ["yes", "Yes, they know it well"]].map(([value, label]) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2.5"><input type="radio" name="knowsTopic" value={value} defaultChecked={value === "no"} className="size-5 accent-primary" />{label}</label>
          ))}
        </div>
      </fieldset>
      {account === "ask" ? (
        <div className="flex items-start gap-3.5">
          <input id={`${id}-adult`} name="adult" type="checkbox" required className="mt-1 size-5 shrink-0 accent-primary" />
          <label htmlFor={`${id}-adult`}>I am 18 or older, and I agree to the <Link href="/privacy" target="_blank" className="underline underline-offset-4">privacy page</Link> and the <Link href="/terms" target="_blank" className="underline underline-offset-4">terms and conditions</Link>. If you’re under 18, ask your teacher to add your parent or guardian first.</label>
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">
        {account === "parent" ? "We ask your parent or guardian first, unless they are the coach or have approved this person before. " : ""}
        Your coach gets your first name, the lesson and how to help. Choose someone you know, and ask them if it’s all right to give us their address.
      </p>
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : account === "parent" ? "Ask this coach" : "Send the email"}</Button>
    </form>
  );

  return (
    <section aria-labelledby={id} className="mt-4 space-y-4 rounded-xl border border-border p-5">
      <h4 id={id} className="font-heading text-xl font-medium text-foreground">Your Live Coach</h4>
      {invitation?.reply ? <CoachReplyCard name={invitation.coachName} reply={invitation.reply} /> : null}
      {waiting ? (
        <>
          <p>
            {invitation.state === "waiting_parent" ? `We emailed your parent or guardian to ask if ${invitation.coachName} can be your coach. ${invitation.coachName} hears from us only if they approve.`
              : invitation.state === "sending" ? `The email to ${invitation.coachName} is on its way. If this doesn’t change in a few minutes, cancel and try again.`
              : `We emailed ${invitation.coachName} at ${invitation.coachEmail}. Now find a time to ${verb} them. Their reply will show here.`}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <FreshOnShow label="Check for a reply" />
            <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => cancelCoachAction(invitation.id))}>Cancel this request</Button>
          </div>
        </>
      ) : invitation?.reply ? (
        invitation.reply.listenAgain && open && account !== "closed" ? (
          <details>
            <summary className="min-h-11 cursor-pointer content-center font-semibold">Ask {invitation.coachName} again</summary>
            <div className="pt-3">{form}</div>
          </details>
        ) : null
      ) : (
        <>
          {invitation && ENDED[invitation.state] ? (problem ? null : <p>{ENDED[invitation.state]?.(invitation.coachName)}</p>) : <p>Choose a real person, such as a parent, a friend or a neighbour, and {verb} them. We email them what they need to know, and they tell you how it went. It isn’t a test.</p>}
          {open && account !== "closed" ? (
            <details>
              <summary className="min-h-11 cursor-pointer content-center font-semibold text-primary">Ask someone to be my coach</summary>
              <div className="pt-3">{form}</div>
            </details>
          ) : null}
        </>
      )}
      <p role="status" className="text-sm text-error empty:hidden">{problem}</p>
    </section>
  );
}
