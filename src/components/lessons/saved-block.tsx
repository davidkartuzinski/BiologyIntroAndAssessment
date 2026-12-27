"use client";

import { useEffect, useRef, useState } from "react";
import { saveEntryAction } from "@/app/study/lesson-entry-actions";
import { LessonQuestion, RealWorldExercise } from "@/components/lessons/lesson-blocks";
import { TeachingPattern } from "@/components/teaching-patterns";
import type { PatternResponse } from "@/components/teaching-patterns/frame";
import { Button } from "@/components/ui/button";
import type { EntryBlock } from "@/content/teaching-patterns/responses.ts";

const WAIT = 1500;
const OFFLINE = { ok: false, message: "Your last change was not saved. It is still on this page." } as const;

type Status = { kind: "empty" | "waiting" | "saved" } | { kind: "error"; message: string };

/** A lesson activity that saves itself a moment after the student stops typing. */
export function SavedBlock({ block, lesson, initial }: { block: EntryBlock; lesson: { subject: string; id: string; version: number }; initial?: PatternResponse }) {
  const [status, setStatus] = useState<Status>({ kind: initial ? "saved" : "empty" });
  /** What still has to be saved. Only the newest answers matter, so one save runs at a time. */
  const unsaved = useRef<PatternResponse | null>(null);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function save() {
    clearTimeout(timer.current);
    if (saving.current || !unsaved.current) return;
    saving.current = true;
    const answers = unsaved.current;
    unsaved.current = null;
    const result = await saveEntryAction({ subject: lesson.subject, lessonId: lesson.id, version: lesson.version, blockId: block.id, answers }).catch(() => OFFLINE);
    saving.current = false;
    if (!result.ok) {
      unsaved.current ??= answers;
      setStatus({ kind: "error", message: result.message });
    } else if (unsaved.current) {
      void save();
    } else {
      setStatus({ kind: "saved" });
    }
  }

  const latestSave = useRef(save);
  useEffect(() => {
    latestSave.current = save;
  });

  useEffect(() => {
    const leaving = (event: BeforeUnloadEvent) => {
      if (unsaved.current || saving.current) event.preventDefault();
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") void latestSave.current();
    };
    window.addEventListener("beforeunload", leaving);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      document.removeEventListener("visibilitychange", hidden);
      // Moving to another page of the site: save straight away.
      void latestSave.current();
    };
  }, []);

  function onResponse(answers: PatternResponse) {
    unsaved.current = answers;
    setStatus({ kind: "waiting" });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void latestSave.current(), WAIT);
  }

  const hooks = { onResponse, initial };
  return (
    <div>
      {block.type === "teaching-pattern" ? <TeachingPattern block={block} {...hooks} /> : block.type === "question" ? <LessonQuestion {...block} {...hooks} /> : <RealWorldExercise {...block} {...hooks} />}
      <div className="flex min-h-9 flex-wrap items-center gap-3 pt-2 text-sm text-muted-foreground">
        <p role="status">{status.kind === "waiting" ? "Saving…" : status.kind === "saved" ? "Saved" : status.kind === "error" ? <span className="text-error">{status.message}</span> : null}</p>
        {status.kind === "error" ? <Button size="sm" variant="outline" onClick={() => { setStatus({ kind: "waiting" }); void save(); }}>Try again</Button> : null}
      </div>
    </div>
  );
}
