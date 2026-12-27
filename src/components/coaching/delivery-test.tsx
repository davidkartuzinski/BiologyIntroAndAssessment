"use client";

import { useActionState } from "react";
import { deliveryTestAction } from "@/app/study/coach-actions";
import { Button } from "@/components/ui/button";

/** Sends the delivery test. The addresses are only shown: the server reads its own list. */
export function DeliveryTest({ addresses }: { addresses: string[] }) {
  const [result, run, pending] = useActionState(deliveryTestAction, null);
  return (
    <section className="space-y-3 rounded-lg border p-5">
      <h2 className="font-heading text-2xl font-medium">Test the email</h2>
      <p className="text-muted-foreground">Sends one short test email to {addresses.join(", ")}. Pressing again within five minutes may not send another.</p>
      <form action={run} className="space-y-2">
        <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send a test email"}</Button>
        <p role="status" className={result?.ok === false ? "text-sm text-error" : "text-sm empty:hidden"}>
          {result ? (result.ok ? "Resend accepted the email. It should arrive within a few minutes. Look in spam too." : result.message) : null}
        </p>
      </form>
    </section>
  );
}
