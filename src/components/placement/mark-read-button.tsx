"use client";

import { useState, useTransition } from "react";
import { markPlacementItemsAction, type ReadMarkResult } from "@/app/study/placement-read-actions";
import { StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export type MarkItem = { kind: "answer" | "result" | "reply"; itemId: string };

/**
 * "Mark as read" (or "Mark all as read" / "Mark as unread"). The only way a
 * Placement Test item stops being new: opening or viewing never clears it.
 */
export function MarkReadButton({ learnerId, items, state = "read", label }: { learnerId?: string; items: MarkItem[]; state?: "read" | "unread"; label?: string }) {
  const [result, setResult] = useState<ReadMarkResult | null>(null);
  const [pending, startTransition] = useTransition();
  if (items.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => startTransition(async () => setResult(await markPlacementItemsAction({ learnerId, items, state })))}
      >
        {pending ? "Saving…" : (label ?? (state === "read" ? "Mark as read" : "Mark as unread"))}
      </Button>
      {result && !result.ok ? <StatusToast tone="error" role="alert">{result.message}</StatusToast> : null}
    </span>
  );
}
