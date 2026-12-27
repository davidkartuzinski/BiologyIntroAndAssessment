"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { importLessonAction, type ImportResult } from "@/app/study/lesson-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Paste or choose a lesson file, check it, then save it as a draft. */
export function ImportForm({ canSave }: { canSave: boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();
  const change = (value: string) => {
    setText(value);
    setResult(null);
  };
  const submit = (save: boolean) =>
    startTransition(async () => {
      setResult(await importLessonAction({ text, save }).catch(() => ({ ok: false, message: "The file could not be sent. Please try again.", issues: [] })));
    });

  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl font-semibold text-foreground">Add a lesson or lesson plan</h2>
      <div className="space-y-2">
        <label htmlFor={`${id}-text`} className="block font-semibold">Paste the JSON</label>
        <Textarea id={`${id}-text`} className="max-h-96 min-h-40 font-mono text-sm" spellCheck={false} value={text} onChange={(event) => change(event.target.value)} />
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-file`} className="block font-semibold">Or choose a file</label>
        <Input id={`${id}-file`} type="file" accept=".json,application/json" onChange={async (event) => { const file = event.target.files?.[0]; if (file) change(await file.text()); }} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" disabled={pending || !text.trim()} onClick={() => submit(false)}>Check</Button>
        <Button disabled={pending || !canSave || !text.trim()} onClick={() => submit(true)}>Save as draft</Button>
      </div>
      <div role="status">
        {result ? (
          <Alert tone={result.ok ? "success" : "error"} title={result.message}>
            {result.issues.length > 0 ? (
              <ul className="space-y-1">{result.issues.map((issue, index) => <li key={index}><code className="font-mono break-all">{issue.path}</code>: {issue.message}</li>)}</ul>
            ) : null}
            {result.href ? <Link href={result.href} className="font-semibold underline underline-offset-4">Preview it</Link> : null}
          </Alert>
        ) : null}
      </div>
    </section>
  );
}
