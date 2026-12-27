"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { agreeAction } from "@/app/waiting/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Who = "adult" | "parent";

const CHOICES: { who: Who; title: string; body: string }[] = [
  { who: "adult", title: "It’s mine, and I’m 18 or older", body: "You agree for yourself." },
  { who: "parent", title: "It’s for someone under 18, and I’m their parent or guardian", body: "You agree for them. We don’t ask for the child’s name or age." },
];
const LINK = "underline underline-offset-4 hover:text-primary";

/** Asked once on the waiting page, before an account can be approved. */
export function AgreementForm({ initial = null }: { initial?: Who | null }) {
  const [result, action, pending] = useActionState(agreeAction, null);
  const [who, setWho] = useState<Who | null>(initial);

  // Sent by hand: a plain form action would clear what was typed when something is missing.
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => action(form));
  }

  return (
    <form onSubmit={send} className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="mb-3 font-heading text-2xl font-medium">Who is this account for?</legend>
        {CHOICES.map((choice) => (
          <label key={choice.who} className="flex cursor-pointer items-start gap-3.5 rounded-xl border border-border bg-surface-elevated p-4 has-checked:border-primary">
            <input type="radio" name="who" value={choice.who} checked={who === choice.who} onChange={() => setWho(choice.who)} required className="mt-1 size-5 shrink-0 accent-primary" />
            <span>
              <span className="block font-semibold">{choice.title}</span>
              <span className="block text-sm text-muted-foreground">{choice.body}</span>
            </span>
          </label>
        ))}
        <p className="text-sm text-muted-foreground">Are you under 18? Stop here and ask your parent or guardian to answer this.</p>
      </fieldset>
      {who === "parent" ? (
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="font-semibold">Your full name</span>
            <Input name="guardianName" autoComplete="name" required minLength={2} maxLength={120} />
          </label>
          <label className="block space-y-1.5">
            <span className="font-semibold">Your email address</span>
            <Input name="guardianEmail" type="email" autoComplete="email" required maxLength={254} aria-describedby="guardian-email-note" />
            <span id="guardian-email-note" className="block text-sm text-muted-foreground">Yours, not the child’s. An administrator will write to you to check before the account opens.</span>
          </label>
        </div>
      ) : null}
      {who ? (
        <>
          <div className="flex items-start gap-3.5">
            <input id="agree" name="agree" type="checkbox" required className="mt-1 size-5 shrink-0 accent-primary" />
            <label htmlFor="agree">
              {who === "parent" ? "I am the child’s parent or legal guardian. I have read the " : "I have read the "}
              <Link href="/privacy" target="_blank" className={LINK}>privacy page</Link> and the{" "}
              <Link href="/terms" target="_blank" className={LINK}>terms and conditions</Link>, and I agree
              {who === "parent" ? " that the site may keep and use the child’s information as they describe." : " to them."}
            </label>
          </div>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save my answer"}</Button>
        </>
      ) : null}
      <p role="status" className="text-sm">{result ? <span className={result.ok ? "text-feedback" : "text-error"}>{result.message}</span> : null}</p>
    </form>
  );
}
