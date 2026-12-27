"use client";

import { useActionState } from "react";
import { withdrawAction } from "@/app/waiting/actions";
import { Button } from "@/components/ui/button";

const BOX = "mt-1 size-5 shrink-0 accent-primary";

/** For the parent or guardian. It closes the account at once. */
export function WithdrawForm() {
  const [result, action, pending] = useActionState(withdrawAction, null);
  return (
    <form action={action} className="space-y-4">
      <p>The account closes straight away, and nobody can review the work any more.</p>
      <div className="flex items-start gap-3.5">
        <input id="withdraw-sure" name="sure" type="checkbox" required className={BOX} />
        <label htmlFor="withdraw-sure">I am the parent or guardian, and I withdraw my agreement.</label>
      </div>
      <div className="flex items-start gap-3.5">
        <input id="withdraw-delete" name="delete" type="checkbox" className={BOX} />
        <label htmlFor="withdraw-delete">Please also delete the account and everything saved in it.</label>
      </div>
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Closing…" : "Withdraw and close the account"}</Button>
      <p role="status" className="text-sm">{result && !result.ok ? <span className="text-error">{result.message}</span> : null}</p>
    </form>
  );
}
