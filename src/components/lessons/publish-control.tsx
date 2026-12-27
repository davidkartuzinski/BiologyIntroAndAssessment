"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { publishLessonAction, type PublishResult } from "@/app/study/lesson-actions";
import { Button } from "@/components/ui/button";
import { subjectName } from "@/lib/subjects/rules.ts";

/** Shows or hides a lesson. shownVersion is what students read now, or null. */
export function PublishControl({ subject, id, version, shownVersion }: { subject: string; id: string; version: number; shownVersion: number | null }) {
  const [result, setResult] = useState<PublishResult | null>(null);
  const [pending, startTransition] = useTransition();
  const change = (visible: boolean) => startTransition(async () => setResult(await publishLessonAction({ subject, id, version, visible })));
  return (
    <section aria-labelledby="publish-heading" className="space-y-3 border-y border-border py-5">
      <h2 id="publish-heading" className="font-heading text-xl font-medium">
        {shownVersion === null ? "Students can’t see this lesson" : shownVersion === version ? "Students see this version" : `Students still see version ${shownVersion}`}
      </h2>
      {shownVersion === null ? <p>Read it through first. Publishing opens it to every student who has {subjectName(subject)}, and adds its new words to their dictionary. You choose each student’s subjects in <Link href="/study/admin/people" className="font-semibold text-primary underline underline-offset-4">People</Link>.</p> : null}
      {shownVersion !== null && shownVersion !== version ? <p>Publishing version {version} replaces it. Students keep what they wrote.</p> : null}
      <div className="flex flex-wrap gap-3">
        {shownVersion === version ? null : <Button disabled={pending} onClick={() => change(true)}>Publish version {version}</Button>}
        {shownVersion === null ? null : <Button variant="outline" disabled={pending} onClick={() => change(false)}>Hide from students</Button>}
      </div>
      <p role="status" className="text-sm">{result ? <span className={result.ok ? "text-feedback" : "text-error"}>{result.message}</span> : null}</p>
    </section>
  );
}
