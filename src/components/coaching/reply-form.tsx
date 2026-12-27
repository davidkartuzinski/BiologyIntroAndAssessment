"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { replyAction } from "@/app/coach/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_NOTES_LENGTH } from "@/components/coaching/limits";

const BOX = "mt-1 size-5 shrink-0 accent-primary";

export function ReplyForm({ token, studentName, shows }: { token: string; studentName: string; shows: boolean }) {
  const [result, action, pending] = useActionState(replyAction.bind(null, token), null);

  // Sent by hand: a plain form action would clear what was typed when something goes wrong.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  }

  const outcomes = [
    { value: "understood", title: shows ? `${studentName} can do it` : `${studentName} explained it well`, body: shows ? "You saw each step." : "You could follow it, and your questions got an answer." },
    { value: "study_more", title: "A little more study would help", body: "Some of it was unclear. That is useful to know, and it is not a fail." },
  ];
  const choices = [
    { name: "listenAgain", label: `I’m happy to ${shows ? "watch" : "listen to"} this one again. ${studentName} can email me about it.` },
    { name: "futureLessons", label: `${studentName} can also email me about future lessons.` },
    { name: "courseNews", label: "You can email me about courses I could take myself." },
  ];
  return (
    <form onSubmit={send} className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="mb-3 font-heading text-2xl font-medium">How did it go?</legend>
        {outcomes.map((outcome) => (
          <label key={outcome.value} className="flex cursor-pointer items-start gap-3.5 rounded-xl border border-border bg-surface-elevated p-4 has-checked:border-primary">
            <input type="radio" name="outcome" value={outcome.value} required className={BOX} />
            <span><span className="block font-semibold">{outcome.title}</span><span className="block text-sm text-muted-foreground">{outcome.body}</span></span>
          </label>
        ))}
      </fieldset>
      <label className="block space-y-1.5">
        <span className="font-semibold">Notes (optional)</span>
        <Textarea name="notes" rows={4} maxLength={MAX_NOTES_LENGTH} aria-describedby="notes-hint" />
        <span id="notes-hint" className="block text-sm text-muted-foreground">What was clear? What could {studentName} look at again? {studentName} and their teacher can read this.</span>
      </label>
      <fieldset className="space-y-3">
        <legend className="mb-3 font-semibold">May we email you again? Only if you tick a box.</legend>
        {choices.map((choice) => (
          <label key={choice.name} className="flex cursor-pointer items-start gap-3.5"><input type="checkbox" name={choice.name} className={BOX} /><span>{choice.label}</span></label>
        ))}
      </fieldset>
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send my reply"}</Button>
      <p role="status" className="text-sm text-error empty:hidden">{result?.message}</p>
    </form>
  );
}
