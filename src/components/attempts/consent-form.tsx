"use client";

import { useActionState } from "react";
import { saveConsentAction } from "@/app/study/actions";
import { StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const ITEMS = [
  {
    kind: "reviewer_access",
    title: "Let David review my work",
    body: "David (reviewer) can see my submitted answers, photos, and feedback inside this site.",
  },
  {
    kind: "submission_emails",
    title: "Email copies of my submissions and feedback to David",
    body: "No copies are being sent yet. They will start only after this is on and has been approved. Emails that only say something is waiting never contain your work.",
  },
] as const;

export function ConsentForm({ current }: { current: Record<string, boolean> }) {
  const [state, action, pending] = useActionState(saveConsentAction, null);
  return (
    <form action={action} className="space-y-4">
      {ITEMS.map((item) => (
        <div key={item.kind} className="flex items-start gap-3.5 rounded-xl border border-border bg-surface-elevated p-5 transition-colors has-checked:border-primary/50">
          <input
            id={item.kind}
            name={item.kind}
            type="checkbox"
            defaultChecked={current[item.kind]}
            className="mt-1.5 size-5 shrink-0 accent-primary"
            aria-describedby={`${item.kind}-desc`}
          />
          <div className="space-y-1">
            <label htmlFor={item.kind} className="block cursor-pointer font-semibold text-foreground">{item.title}</label>
            <p id={`${item.kind}-desc`} className="text-sm text-muted-foreground">{item.body}</p>
          </div>
        </div>
      ))}
      <p className="text-sm text-muted-foreground">You can change these at any time. Every change is recorded with the date.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>Save settings</Button>
      </div>
      {state ? (
        <StatusToast tone={state.ok ? "success" : "error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </StatusToast>
      ) : null}
    </form>
  );
}
