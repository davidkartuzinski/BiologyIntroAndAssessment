"use client";

import { useId, useState, useTransition } from "react";
import { createLessonKeyAction, revokeLessonKeyAction, type KeyResult } from "@/app/study/lesson-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ApiKey } from "@/lib/lessons/store";

export function ApiKeys({ keys }: { keys: ApiKey[] }) {
  const id = useId();
  const [name, setName] = useState("");
  const [subjects, setSubjects] = useState("biology");
  const [result, setResult] = useState<KeyResult | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<KeyResult>) =>
    startTransition(async () => {
      setConfirming(null);
      setResult(await action().catch(() => ({ ok: false as const, message: "The change could not be sent. Please try again." })));
    });

  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl font-semibold text-foreground">API keys</h2>
      <p className="max-w-[66ch]">A key lets a script or automation add drafts without signing in. You do not need one to paste a lesson above. Never paste a key into a chat with an AI.</p>
      <form className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(event) => { event.preventDefault(); run(() => createLessonKeyAction({ name, subjects })); }}>
        <div className="space-y-2">
          <label htmlFor={`${id}-name`} className="block font-semibold">Name</label>
          <Input id={`${id}-name`} required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="space-y-2">
          <label htmlFor={`${id}-subjects`} className="block font-semibold">Subjects, separated by commas</label>
          <Input id={`${id}-subjects`} required value={subjects} onChange={(event) => setSubjects(event.target.value)} />
        </div>
        <Button type="submit" disabled={pending}>Create key</Button>
      </form>
      <div role="status">
        {result ? (
          <Alert tone={result.ok ? "success" : "error"} title={result.message}>
            {result.ok && result.key ? <code className="font-mono break-all select-all">{result.key}</code> : null}
          </Alert>
        ) : null}
      </div>
      <ul className="divide-y divide-border">
        {keys.map((key) => (
          <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span><strong>{key.name}</strong> <span className="text-sm text-muted-foreground">ends in {key.hint}, for {key.subjects.join(", ")}</span></span>
            {key.revokedAt ? <span className="text-sm text-muted-foreground">Off</span> : confirming === key.id ? (
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm">Turn off for good?</span>
                <Button size="sm" variant="destructive" disabled={pending} onClick={() => run(() => revokeLessonKeyAction(key.id))}>Turn off</Button>
                <Button size="sm" variant="outline" onClick={() => setConfirming(null)}>Keep</Button>
              </span>
            ) : <Button size="sm" variant="outline" onClick={() => setConfirming(key.id)}>Turn off</Button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
