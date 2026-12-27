"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { flagFeedbackAction, reviewAction } from "@/app/study/actions";
import { StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { OUTCOME_LABELS } from "@/lib/attempts/logic";

const OUTCOMES = [
  { value: "clear", label: OUTCOME_LABELS.clear },
  { value: "developing", label: OUTCOME_LABELS.developing },
  { value: "revisit", label: OUTCOME_LABELS.revisit },
  { value: "not_assessed", label: OUTCOME_LABELS.not_assessed },
  { value: "reflection_noted", label: "Reflection noted (not judged)" },
];

/** Placement Test multiple choice: the same stored outcome values, named for a right/wrong check. */
const PLACEMENT_MC_OUTCOMES = [
  { value: "clear", label: "Correct" },
  { value: "revisit", label: "Incorrect" },
  { value: "not_assessed", label: "Didn't know" },
];

export function ReviewForm({ attemptId, isReflection, placement, learnerName = "Lauren", nextHref }: {
  attemptId: string;
  isReflection: boolean;
  placement?: "multiple_choice" | "other";
  learnerName?: string;
  /** The next answer to review. With one, the main button saves and opens it. */
  nextHref?: string | null;
}) {
  const router = useRouter();
  const openNext = useRef(false);
  const [state, action, pending] = useActionState(reviewAction, null);
  const kept = state && !state.ok ? state : null;
  useEffect(() => {
    if (state?.ok && openNext.current && nextHref) router.push(nextHref);
    openNext.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per saved review, not when the queue changes
  }, [state]);
  const options =
    placement === "multiple_choice"
      ? PLACEMENT_MC_OUTCOMES
      : OUTCOMES.filter((option) => (isReflection ? option.value === "reflection_noted" || option.value === "not_assessed" : option.value !== "reflection_noted"));
  return (
    <form action={action} className="space-y-4" key={kept?.latestAttemptId ?? "review"}>
      <input type="hidden" name="attemptId" value={attemptId} />
      <fieldset className="space-y-2.5">
        <legend className="text-sm font-semibold text-foreground">Result</legend>
        <div className="flex flex-wrap gap-2.5">
          {options.map((option) => (
            <label
              key={option.value}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-sm text-foreground transition-colors hover:border-primary/40 has-checked:border-primary has-checked:bg-primary-soft"
            >
              <input
                type="radio"
                name="outcome"
                value={option.value}
                required
                defaultChecked={kept?.outcome === option.value}
                className="size-4 accent-primary"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <label htmlFor={`comments-${attemptId}`} className="block text-sm font-semibold text-foreground">
          {placement ? `Private note — ${learnerName} never sees this` : `Feedback for ${learnerName}`}
        </label>
        <Textarea id={`comments-${attemptId}`} name="comments" rows={4} className={placement ? undefined : "rounded-none border-0 border-b-2 border-feedback bg-feedback-surface font-serif text-feedback italic"} defaultValue={kept?.comments ?? ""} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {nextHref ? <Button type="submit" disabled={pending} onClick={() => { openNext.current = true; }}>Save and open next</Button> : null}
        <Button type="submit" variant={nextHref ? "outline" : "default"} disabled={pending} onClick={() => { openNext.current = false; }}>Save review</Button>
      </div>
      {state ? (
        <StatusToast tone={state.ok ? "success" : "error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </StatusToast>
      ) : null}
      {kept?.latestAttemptId ? (
        <Link
          href={`/study/review/${kept.latestAttemptId}`}
          className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
        >
          Open the latest attempt (your comments are still in the box above to copy)
        </Link>
      ) : null}
    </form>
  );
}

export function FlagForm({ aiFeedbackId }: { aiFeedbackId: string }) {
  const [state, action, pending] = useActionState(flagFeedbackAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="aiFeedbackId" value={aiFeedbackId} />
      <label htmlFor={`flag-${aiFeedbackId}`} className="block text-sm font-semibold text-foreground">What is wrong with this AI feedback?</label>
      <Textarea id={`flag-${aiFeedbackId}`} name="reason" rows={2} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>Flag as incorrect</Button>
      {state ? (
        <StatusToast tone={state.ok ? "success" : "error"} role={state.ok ? "status" : "alert"}>
          {state.message}
        </StatusToast>
      ) : null}
    </form>
  );
}
