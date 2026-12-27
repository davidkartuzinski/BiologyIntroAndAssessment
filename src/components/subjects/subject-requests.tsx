"use client";

import { useState, useTransition } from "react";
import { askForSubjectAction } from "@/app/study/subject-actions";
import { Button } from "@/components/ui/button";

/** The subjects a student doesn't have, each with a button to ask for it. */
export function SubjectRequests({ subjects }: { subjects: { id: string; name: string; asked: boolean }[] }) {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <ul className="flex flex-wrap items-center gap-3">
        {subjects.map((subject) => (
          <li key={subject.id}>
            {subject.asked
              ? <span className="inline-flex min-h-11 items-center">You asked for {subject.name}. Your teacher has not decided yet.</span>
              : <Button variant="outline" disabled={pending} onClick={() => startTransition(async () => setResult(await askForSubjectAction(subject.id)))}>Ask for {subject.name}</Button>}
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm">{result ? <span className={result.ok ? "text-feedback" : "text-error"}>{result.message}</span> : null}</p>
    </>
  );
}
