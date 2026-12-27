"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { decideSignUpAction } from "./actions";

export function DecisionForm({ userId, name, declined }: { userId: string; name: string; declined: boolean }) {
  const [result, action, pending] = useActionState(decideSignUpAction, null);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" name="decision" value="approve" disabled={pending} aria-label={`Approve ${name} as a student`}>Approve</Button>
        {declined ? null : (
          <Button type="submit" name="decision" value="decline" variant="outline" disabled={pending} aria-label={`Decline ${name}`}>Decline</Button>
        )}
      </div>
      <p role="status" className="text-xs">{result && !result.ok ? <span className="text-error">{result.message}</span> : null}</p>
    </form>
  );
}
