"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { revisionStart, type AnswerFormStart, type PreviousSubmission } from "@/lib/attempts/logic";
import { saveDraftAction, submitAttemptAction, type ActionResult } from "@/app/study/actions";
import { PhotoUpload } from "@/components/attempts/photo-upload";
import { PEN_BOX } from "@/components/ruled";
import { Alert, StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Part = { id: string; label: string; prompt: string };

export type AnswerFormProps = {
  questionId: string;
  questionNumber: number;
  parts: Part[];
  isReflection: boolean;
  hasAttempts: boolean;
  draft: AnswerFormStart | null;
  /** Latest submitted attempt for this question; null on a first attempt. */
  previous: PreviousSubmission | null;
  draftPhotos: { id: string; createdAt: string }[];
  maxPhotos: number;
};

const SUPPORT = [
  { code: "I", label: "I: independent" },
  { code: "N", label: "N: used notes or dictionary" },
  { code: "H", label: "H: discussed with someone" },
];

/** Read-only copy of a submitted answer. React escapes the text; line breaks are kept. */
function PreviousAnswer({ id, value }: { id: string; value: string }) {
  return (
    <div id={id} className="rounded-xl border border-dashed border-border bg-surface-elevated px-4 py-3 text-sm">
      <p className="text-xs font-semibold text-muted-foreground">Your previous answer</p>
      <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{value || "(left blank)"}</p>
    </div>
  );
}

export function AnswerForm(props: AnswerFormProps) {
  // Decided once when the form opens; later refreshes keep what she is typing.
  const [start] = useState(() => revisionStart(props.draft, props.previous, props.parts.map((part) => part.id)));
  const initial = start.kind === "choose" ? start.draft : start;
  const [choosing, setChoosing] = useState(start.kind === "choose");
  const [text, setText] = useState(initial.text);
  const [parts, setParts] = useState<Record<string, string>>(initial.parts);
  const [assistance, setAssistance] = useState(initial.assistance ?? "");
  const [unclearWords, setUnclearWords] = useState(initial.unclearWords);
  const [status, setStatus] = useState<ActionResult | null>(
    props.draft ? { ok: true, message: `Draft saved ${new Date(props.draft.updatedAt).toLocaleString()}.` } : null,
  );
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const payload = () => ({ questionId: props.questionId, text, parts, assistance, unclearWords });

  // Autosave the draft a few seconds after typing stops.
  useEffect(() => {
    if (!dirty) return;
    timer.current = setTimeout(() => {
      startTransition(async () => {
        const result = await saveDraftAction(payload());
        setStatus(result.ok ? { ok: true, message: `Draft saved ${new Date(result.at ?? Date.now()).toLocaleTimeString()}.` } : result);
        if (result.ok) setDirty(false);
      });
    }, 3000);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payload is rebuilt from these values
  }, [dirty, text, parts, assistance, unclearWords]);

  function edit<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setDirty(true);
      setStatus({ ok: true, message: "Unsaved changes…" });
    };
  }

  function submit() {
    if (timer.current) clearTimeout(timer.current);
    startTransition(async () => {
      const result = await submitAttemptAction(payload());
      setStatus(result);
      if (result.ok) setDirty(false);
    });
  }

  const base = `q${props.questionNumber}`;
  const previous = props.previous;

  function startFromSubmitted() {
    if (start.kind !== "choose") return;
    setText(start.submitted.answer.text ?? "");
    setParts(Object.fromEntries(props.parts.map((part) => [part.id, start.submitted.answer.parts?.[part.id] ?? ""])));
    setChoosing(false);
    setDirty(true); // autosave replaces the old draft with the submitted answer
    setStatus({ ok: true, message: "Starting from your submitted answer. Your old draft will be replaced when this saves." });
  }

  return (
    <form
      className="space-y-6 border-t border-border pt-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="text-sm font-semibold text-foreground">{props.hasAttempts ? "Revised answer (your earlier attempts are kept)" : "Your answer"}</p>
      {previous && !choosing ? (
        <p className="text-sm text-muted-foreground">
          “Your previous answer” is shown for reference only. The box under it starts with the same words: change what you need there. Whatever is in the boxes when you submit becomes your new attempt.
        </p>
      ) : null}
      {choosing && start.kind === "choose" ? (
        <Alert tone="warning" role="alert">
          <div className="space-y-3">
            <p className="font-semibold">
              You have a saved draft (saved {new Date(start.draft.updatedAt).toLocaleString()}) that is different from your submitted answer. Which do you want to edit?
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setChoosing(false)}>
                Continue my saved draft
              </Button>
              <Button type="button" variant="outline" onClick={startFromSubmitted}>
                Start from my submitted answer
              </Button>
            </div>
            <p>Your submitted answer is kept either way.</p>
          </div>
        </Alert>
      ) : props.parts.length > 0 ? (
        props.parts.map((part) => (
          <div key={part.id} className="space-y-2">
            <label htmlFor={`${base}-${part.id}`} className="block text-sm font-semibold text-foreground">
              {part.label}. {part.prompt}
            </label>
            {previous ? <PreviousAnswer id={`${base}-${part.id}-previous`} value={previous.answer.parts?.[part.id] ?? ""} /> : null}
            <Textarea
              id={`${base}-${part.id}`}
              aria-describedby={previous ? `${base}-${part.id}-previous` : undefined}
              value={parts[part.id] ?? ""}
              onChange={(event) => edit(setParts)({ ...parts, [part.id]: event.target.value })}
              rows={3}
              className={PEN_BOX}
            />
          </div>
        ))
      ) : (
        <div className="space-y-2">
          <label htmlFor={`${base}-text`} className={previous ? "block text-sm font-semibold text-foreground" : "sr-only"}>
            {previous ? "Your revised answer" : `Answer to question ${props.questionNumber}`}
          </label>
          {previous ? <PreviousAnswer id={`${base}-text-previous`} value={previous.answer.text} /> : null}
          <Textarea
            id={`${base}-text`}
            aria-describedby={previous ? `${base}-text-previous` : undefined}
            value={text}
            onChange={(event) => edit(setText)(event.target.value)}
            rows={5}
            className={PEN_BOX}
          />
        </div>
      )}

      <PhotoUpload questionId={props.questionId} initial={props.draftPhotos} maxCount={props.maxPhotos} />

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-foreground">Support used</legend>
        <div className="flex flex-wrap gap-2.5">
          {SUPPORT.map((option) => (
            <label
              key={option.code}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-sm text-foreground transition-colors hover:border-primary/40 has-checked:border-primary has-checked:bg-primary-soft"
            >
              <input
                type="radio"
                name={`${base}-support`}
                value={option.code}
                checked={assistance === option.code}
                onChange={() => edit(setAssistance)(option.code)}
                className="size-4 accent-primary"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <label htmlFor={`${base}-unclear`} className="block text-sm font-semibold text-foreground">
          A word or phrase that was unclear (optional)
        </label>
        <Input
          id={`${base}-unclear`}
          value={unclearWords}
          onChange={(event) => edit(setUnclearWords)(event.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button type="button" variant="outline" disabled={pending || choosing} onClick={() => startTransition(async () => {
          const result = await saveDraftAction(payload());
          setStatus(result.ok ? { ok: true, message: "Draft saved." } : result);
          if (result.ok) setDirty(false);
        })}>
          Save draft
        </Button>
        <Button type="submit" disabled={pending || choosing}>
          {props.hasAttempts ? "Submit revised answer" : "Submit answer"}
        </Button>
        <span className="text-sm text-muted-foreground">Status: {props.hasAttempts ? "submitted earlier; editing a new draft" : "draft"}</span>
      </div>
      {status ? (
        <StatusToast tone={status.ok ? "info" : "error"} role={status.ok ? "status" : "alert"}>
          {status.message}
        </StatusToast>
      ) : null}
    </form>
  );
}
