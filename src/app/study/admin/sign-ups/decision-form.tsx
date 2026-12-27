"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { decideSignUpAction } from "./actions";

export function DecisionForm({ userId, name, declined, blocked, parentEmail }: { userId: string; name: string; declined: boolean; blocked: boolean; parentEmail: string | null }) {
  const [result, action, pending] = useActionState(decideSignUpAction, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      {parentEmail ? (
        <label className="flex max-w-sm items-start gap-3 text-sm">
          <input type="checkbox" name="checkedWith" value={parentEmail} className="mt-0.5 size-5 shrink-0 accent-primary" />
          I wrote to this parent or guardian, and they confirmed that they agree.
        </label>
      ) : null}
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" name="decision" value="approve" disabled={pending || blocked} aria-label={`Approve ${name} as a student`}>Approve</Button>
        {declined ? null : (
          <Button type="submit" name="decision" value="decline" variant="outline" disabled={pending} aria-label={`Decline ${name}`}>Decline</Button>
        )}
      </div>
      <p role="status" className="text-xs">{result && !result.ok ? <span className="text-error">{result.message}</span> : null}</p>
    </form>
  );
}
