"use client";

import { SignOutButton, SignUp, useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Choice = "adult" | "parent" | "under18";

const CHOICES: [Choice, string][] = [
  ["adult", "Me, and I’m 18 or older"],
  ["parent", "A child I look after"],
  ["under18", "Me, and I’m under 18"],
];
const HEADING = "font-heading text-3xl font-medium outline-none";

/**
 * Asks who the account is for before the sign-up form, so that a child is not
 * asked for details without a parent. This only guides people: the waiting
 * page asks for the agreement itself, and nobody is approved without it.
 */
export function SignUpSteps() {
  const { isSignedIn } = useAuth();
  const pathname = usePathname();
  const [choice, setChoice] = useState<Choice | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (choice) heading.current?.focus();
  }, [choice]);

  // The later steps of the form have their own addresses. Going back to the question there would lose the person's place.
  if (pathname !== "/sign-up" && !choice) return <SignUp />;

  if (!choice) {
    return (
      <div className="w-full max-w-md space-y-5">
        <h1 className={HEADING}>Who is this account for?</h1>
        <div className="grid gap-3">
          {CHOICES.map(([value, label]) => (
            <button key={value} type="button" onClick={() => setChoice(value)} className="min-h-14 cursor-pointer rounded-xl border border-border bg-surface-elevated px-5 py-3 text-left font-semibold transition-colors hover:border-primary">
              {label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const back = <Button type="button" variant="outline" onClick={() => setChoice(null)}>Change my answer</Button>;

  if (choice === "under18") {
    return (
      <div className="w-full max-w-md space-y-5">
        <h1 ref={heading} tabIndex={-1} className={HEADING}>Ask your parent or guardian to do this with you</h1>
        <p>They need to agree before you can have an account. Show them this page and ask them to choose “A child I look after”.</p>
        <p>Please don’t fill in the form yourself.</p>
        {back}
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-6">
      <div className="w-full space-y-4">
        <h1 ref={heading} tabIndex={-1} className={HEADING}>{choice === "parent" ? "Create an account for a child" : "Create your account"}</h1>
        {choice === "parent" ? (
          <>
            <p>Fill this in yourself. Use <b>your own email address</b>, unless the child has their own.</p>
            <p>Leave the name empty, or give a first name only. We don’t need anything else about the child.</p>
            <details className="rounded-xl border border-border px-4 py-3">
              <summary className="cursor-pointer font-semibold">I already have an account here, or I have more than one child</summary>
              <div className="mt-3 space-y-3 text-sm">
                <p>Each account needs its own email address. With Gmail, Outlook and iCloud you can add a plus sign and a word to the address you already have, and the emails still reach you:</p>
                <p className="font-semibold break-all">parent<span className="text-primary">+study1</span>@example.com</p>
                <p>Type that address and a password. The Google button always uses your normal address.</p>
              </div>
            </details>
            <p>Afterwards you will be asked to agree for the child. An administrator then writes to you to check, and opens the account.</p>
          </>
        ) : <p>An administrator approves every new account before it opens.</p>}
        {back}
      </div>
      {isSignedIn ? (
        <div className="w-full space-y-4 rounded-xl border border-border p-5">
          <p>You are signed in to an account. Sign out first, then create the new one.</p>
          <SignOutButton redirectUrl="/sign-up"><Button>Sign out</Button></SignOutButton>
        </div>
      ) : <SignUp unsafeMetadata={{ accountFor: choice }} />}
    </div>
  );
}
