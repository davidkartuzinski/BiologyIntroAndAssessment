"use client";

import { useActionState, useId, useState, useTransition } from "react";
import { discardLessonAction, keepLessonAction, startLessonAction } from "@/app/study/lesson-editor-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Starts an empty lesson and opens it in the editor. */
export function NewLessonForm({ subjects }: { subjects: { id: string; name: string }[] }) {
  const id = useId();
  const [result, action, pending] = useActionState(startLessonAction, { message: "" });
  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl font-semibold text-foreground">Write a lesson</h2>
      <p>Start with the title. You can write or paste the text first, and add pictures, videos and activities afterwards.</p>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1 space-y-1.5">
          <label htmlFor={`${id}-title`} className="block font-semibold">Title</label>
          <Input id={`${id}-title`} name="title" required maxLength={300} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-subject`} className="block font-semibold">Subject</label>
          <select id={`${id}-subject`} name="subject" className="block min-h-13 border border-input bg-surface-elevated px-3">
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </div>
        <Button type="submit" disabled={pending}>Start writing</Button>
      </form>
      <div role="status">{result.message ? <Alert tone="error">{result.message}</Alert> : null}</div>
    </section>
  );
}

export type Copy = { subject: string; id: string; revision: number };

/** Throws away what is not saved as a version yet, after asking once more. "copy" gives the newest revision at that moment. */
export function DiscardButton({ copy, label, question, after }: { copy: () => Promise<Copy> | Copy; label: string; question: string; after: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const discard = () =>
    startTransition(async () => {
      const result = await Promise.resolve(copy()).then(discardLessonAction).catch(() => ({ ok: false, message: "Nothing was removed. Please try again." }) as const);
      if (result.ok) window.location.assign(after);
      else setError(result.message);
    });
  if (!asking) return <Button variant="outline" onClick={() => setAsking(true)}>{label}</Button>;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-3">
      <p>{question}</p>
      <Button variant="destructive" disabled={pending} onClick={discard}>Yes, remove it for good</Button>
      <Button variant="outline" disabled={pending} onClick={() => setAsking(false)}>No, keep it</Button>
      {error ? <p role="alert" className="text-error">{error}</p> : null}
    </div>
  );
}

/** A newer version was saved after this writing began, for example by Gemini through the lesson API. */
export function VersionChoice({ copy, latestVersion, after }: { copy: Copy; latestVersion: number; after: string }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const keep = () =>
    startTransition(async () => {
      const result = await keepLessonAction(copy).catch(() => ({ ok: false, message: "Nothing was changed. Please try again." }) as const);
      if (result.ok) window.location.assign(after);
      else setError(result.message);
    });
  return (
    <Alert tone="warning" title={`Version ${latestVersion} was added after you started writing`}>
      <p className="mb-3">It came from the lesson API, a pasted file or another window. Which one do you want to go on with? Version {latestVersion} stays in the saved lessons either way.</p>
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={keep}>Go on with my writing</Button>
        <DiscardButton copy={() => copy} label={`Use version ${latestVersion} instead`} question="Your unsaved writing will be removed." after={after} />
      </div>
      {error ? <p role="alert">{error}</p> : null}
    </Alert>
  );
}
