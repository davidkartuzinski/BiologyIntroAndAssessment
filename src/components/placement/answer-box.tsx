"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { savePlacementAnswerAction, submitPlacementAnswerAction, type PlacementResult } from "@/app/study/placement-actions";
import { Button } from "@/components/ui/button";
import { PlacementImage } from "@/components/placement/placement-image";
import { Textarea } from "@/components/ui/textarea";
import { DONT_KNOW, isAnswered, type LearnerQuestion, type PlacementAnswer } from "@/lib/placement/logic";

/**
 * Lauren's answer to one placement question. Saves automatically. Contains
 * only learner-visible question fields; no key or reviewer label reaches it.
 */
export function PlacementAnswerBox({
  question,
  initial,
  imageUrls,
  locked,
}: {
  question: LearnerQuestion;
  initial: PlacementAnswer | null;
  imageUrls: Record<string, string>;
  locked: boolean;
}) {
  const [choice, setChoice] = useState(initial?.choice ?? "");
  const [text, setText] = useState(initial?.text ?? "");
  const [parts, setParts] = useState<Record<string, string>>(initial?.parts ?? {});
  const [status, setStatus] = useState<PlacementResult | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const base = `pt-${question.id}`;
  const dontKnow = choice === DONT_KNOW;

  function save(next: { choice: string; text: string; parts: Record<string, string> }) {
    startTransition(async () => {
      const result = await savePlacementAnswerAction({ questionId: question.id, ...next });
      setStatus(result.ok ? { ok: true, message: `Saved ${new Date(result.at ?? Date.now()).toLocaleTimeString()}.` } : result);
      if (result.ok) setDirty(false);
    });
  }

  // Written answers save a few seconds after typing stops.
  useEffect(() => {
    if (!dirty || locked) return;
    timer.current = setTimeout(() => save({ choice, text, parts }), 2500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save is rebuilt from these values
  }, [dirty, text, parts, choice, locked]);

  const typed = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setDirty(true);
    setStatus({ ok: true, message: "Unsaved changes…" });
  };

  const pick = (value: string) => {
    if (locked) return;
    setChoice(value);
    save({ choice: value, text, parts }); // choices save at once
  };

  const dontKnowButton = question.allowDontKnow ? (
    <label className="flex w-fit items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
      <input
        type="checkbox"
        checked={dontKnow}
        disabled={locked}
        onChange={(event) => {
          const next = event.target.checked ? DONT_KNOW : "";
          setChoice(next);
          save({ choice: next, text: event.target.checked ? "" : text, parts: event.target.checked ? {} : parts });
          if (event.target.checked) {
            setText("");
            setParts({});
          }
        }}
      />
      I don&apos;t know
    </label>
  ) : null;

  return (
    <div className="space-y-2">
      {question.type === "multiple_choice" ? (
        <fieldset className="space-y-2" disabled={locked}>
          <legend className="sr-only">Choose one answer</legend>
          {(question.options ?? []).map((option) => (
            <label key={option.id} className="flex items-start gap-3 rounded-md border p-2">
              <input type="radio" name={base} className="mt-1.5" checked={choice === option.id} onChange={() => pick(option.id)} />
              <span className="space-y-1">
                <span className="block">
                  <span className="font-semibold">{option.id})</span> {option.text}
                </span>
                {option.image ? <PlacementImage image={option.image} url={imageUrls[option.image.path]} small /> : null}
              </span>
            </label>
          ))}
          {question.allowDontKnow ? (
            <label className="flex items-center gap-3 rounded-md border border-dashed p-2">
              <input type="radio" name={base} checked={dontKnow} onChange={() => pick(DONT_KNOW)} />
              <span>I don&apos;t know</span>
            </label>
          ) : null}
        </fieldset>
      ) : (
        <div className="space-y-2">
          {question.parts.length ? (
            question.parts.map((part) => (
              <div key={part.id} className="space-y-1">
                <label htmlFor={`${base}-${part.id}`} className="block text-sm font-medium">
                  {part.label}. {part.prompt}
                </label>
                <Textarea
                  id={`${base}-${part.id}`}
                  value={parts[part.id] ?? ""}
                  disabled={locked || dontKnow}
                  onChange={(event) => typed(setParts)({ ...parts, [part.id]: event.target.value })}
                  rows={3}
                />
              </div>
            ))
          ) : (
            <div className="space-y-1">
              <label htmlFor={`${base}-text`} className="sr-only">Your answer</label>
              <Textarea id={`${base}-text`} value={text} disabled={locked || dontKnow} onChange={(event) => typed(setText)(event.target.value)} rows={4} />
            </div>
          )}
          {dontKnowButton}
        </div>
      )}
      {locked ? (
        <p role="status" className="w-fit rounded-md border border-sky-700 bg-sky-50 px-2 py-0.5 text-sm font-medium text-sky-950">
          Answer submitted
        </p>
      ) : (
        <SubmitAnswer
          disabled={pending || !isAnswered({ text, parts, choice: choice || undefined }, question)}
          onSubmit={async () => {
            // Save what is in the box now, then submit that saved answer.
            if (timer.current) clearTimeout(timer.current);
            const saved = await savePlacementAnswerAction({ questionId: question.id, choice, text, parts });
            if (!saved.ok) return saved;
            setDirty(false);
            return submitPlacementAnswerAction(question.id);
          }}
        />
      )}
      {!locked && status ? (
        <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-sm text-muted-foreground" : "text-sm font-medium text-destructive"}>
          {pending ? "Saving…" : status.message}
        </p>
      ) : null}
    </div>
  );
}

/** "Submit answer" with one confirmation. Once submitted, the answer reaches David and is locked. */
function SubmitAnswer({ disabled, onSubmit }: { disabled: boolean; onSubmit: () => Promise<PlacementResult> }) {
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-1">
      {asking ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-400 bg-amber-50 p-2 text-sm text-amber-950">
          <span>Submit this answer? You cannot change it afterwards.</span>
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setResult(await onSubmit());
                setAsking(false);
              })
            }
          >
            {pending ? "Submitting…" : "Yes, submit"}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button type="button" size="sm" disabled={disabled} onClick={() => { setResult(null); setAsking(true); }}>
          Submit answer
        </Button>
      )}
      {result && !result.ok ? <p role="alert" className="text-sm font-medium text-destructive">{result.message}</p> : null}
    </div>
  );
}
