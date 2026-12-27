"use client";

import { useActionState } from "react";
import type { LinkResult } from "@/app/coach/actions";
import { Button } from "@/components/ui/button";

/** One action from a private link. The page shows the new state when it is done. */
export function LinkButton({ action, label, busy, variant }: { action: () => Promise<LinkResult>; label: string; busy: string; variant?: "outline" }) {
  const [result, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="space-y-2">
      <Button type="submit" variant={variant} disabled={pending}>{pending ? busy : label}</Button>
      <p role="status" className="text-sm text-error empty:hidden">{result?.message}</p>
    </form>
  );
}
