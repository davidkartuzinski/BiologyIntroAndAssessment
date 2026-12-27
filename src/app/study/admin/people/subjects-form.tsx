"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { subjectName, type SubjectAccess } from "@/lib/subjects/rules.ts";
import { subjects } from "@/site/site";
import { setSubjectsAction, type RoleResult } from "./actions";

/** Which subjects a student can open. Saving also answers what they asked for. */
export function SubjectsForm({ userId, name, access }: { userId: string; name: string; access: SubjectAccess }) {
  const [chosen, setChosen] = useState(access.subjects);
  const [result, setResult] = useState<RoleResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="w-full space-y-1">
      {access.asked.length > 0 ? <p className="text-sm font-semibold">Asked for {access.asked.map(subjectName).join(" and ")}. Tick it to allow it, then save. Saving without it says no.</p> : null}
      <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <legend className="sr-only">Subjects for {name}</legend>
        {subjects.map((subject) => (
          <label key={subject.id} className="flex min-h-11 items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-primary"
              checked={chosen.includes(subject.id)}
              onChange={(event) => {
                setChosen(event.target.checked ? [...chosen, subject.id] : chosen.filter((id) => id !== subject.id));
                setResult(null);
              }}
            />
            {subject.name}
          </label>
        ))}
        <Button variant="outline" disabled={pending} aria-label={`Save the subjects for ${name}`} onClick={() => startTransition(async () => setResult(await setSubjectsAction({ userId, subjects: chosen })))}>Save subjects</Button>
      </fieldset>
      <p role="status" className="text-xs">{result ? <span className={result.ok ? "text-feedback" : "text-error"}>{result.message}</span> : null}</p>
    </div>
  );
}
