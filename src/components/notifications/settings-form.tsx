"use client";

import { useActionState } from "react";
import { saveNotificationsAction } from "@/app/study/notification-actions";
import { StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type Item = { kind: string; title: string; body: string; on: boolean };

export function NotificationForm({ items }: { items: Item[] }) {
  const [state, action, pending] = useActionState(saveNotificationsAction, null);
  return (
    // The key puts the saved choices back on screen when they change on the server.
    <form action={action} key={items.map((item) => item.on).join()} className="space-y-4">
      {items.map((item) => (
        <div key={item.kind} className="flex items-start gap-3.5 rounded-xl border border-border bg-surface-elevated p-5 transition-colors has-checked:border-primary/50">
          <input id={`email-${item.kind}`} name={item.kind} type="checkbox" defaultChecked={item.on} className="mt-1.5 size-5 shrink-0 accent-primary" aria-describedby={`email-${item.kind}-desc`} />
          <div className="space-y-1">
            <label htmlFor={`email-${item.kind}`} className="block cursor-pointer font-semibold text-foreground">{item.title}</label>
            <p id={`email-${item.kind}-desc`} className="text-sm text-muted-foreground">{item.body}</p>
          </div>
        </div>
      ))}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save email settings"}</Button>
      {state ? <StatusToast tone={state.ok ? "success" : "error"} role={state.ok ? "status" : "alert"}>{state.message}</StatusToast> : null}
    </form>
  );
}
