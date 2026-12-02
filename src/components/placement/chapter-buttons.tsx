"use client";

import { useState, useTransition } from "react";
import { submitChapterAction, type PlacementResult } from "@/app/study/placement-actions";
import { Button } from "@/components/ui/button";

/** A button that asks once more before acting, then shows the result. */
export function ConfirmButton({ label, confirmLabel, warning, action, variant = "default" }: {
  label: string;
  confirmLabel: string;
  warning?: string;
  action: () => Promise<PlacementResult>;
  variant?: "default" | "outline";
}) {
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      {asking ? (
        <div className="space-y-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          {warning ? <p>{warning}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  setResult(await action());
                  setAsking(false);
                })
              }
            >
              {pending ? "Working…" : confirmLabel}
            </Button>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setAsking(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant={variant} onClick={() => { setResult(null); setAsking(true); }}>
          {label}
        </Button>
      )}
      {result ? (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm" : "text-sm font-medium text-destructive"}>
          {result.message}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitChapterButton({ chapter, unanswered }: { chapter: number; unanswered: number[] }) {
  return (
    <ConfirmButton
      label="Submit chapter (optional)"
      confirmLabel={`Yes, submit Chapter ${chapter}`}
      warning={
        unanswered.length
          ? `Still to answer: ${unanswered.map((n) => `Q${n}`).join(", ")}. Every question needs an answer or “I don't know” before you can submit.`
          : "Every answer in this chapter will be locked and sent to David. You do not need this step: answers you have already submitted one by one have reached him. Each result appears once he has reviewed it."
      }
      action={() => submitChapterAction(chapter)}
    />
  );
}
