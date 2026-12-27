"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveEntryAction, sendEntryAction } from "@/app/study/lesson-entry-actions";
import { LessonQuestion, RealWorldExercise } from "@/components/lessons/lesson-blocks";
import { TeachingPattern } from "@/components/teaching-patterns";
import type { PatternResponse } from "@/components/teaching-patterns/frame";
import { Button } from "@/components/ui/button";
import { readableResponse, workOnly, type EntryBlock } from "@/content/teaching-patterns/responses.ts";
import { sameEntry } from "@/lib/lessons/same-entry.ts";

const WAIT = 1500;
const OFFLINE = { ok: false, message: "Your last change was not saved. It is still on this page." } as const;

type Status = { kind: "empty" | "waiting" | "saved" } | { kind: "error"; message: string };

/** For an activity a teacher grades. "sent" is the newest answer the student sent, if any. */
export type SendState = { mayGrade: boolean; sent: { answers: PatternResponse; sentAt: string; graded: boolean; current: boolean } | null };

/** A lesson activity that saves itself a moment after the student stops typing. */
export function SavedBlock({ block, lesson, initial, grading }: { block: EntryBlock; lesson: { subject: string; id: string; version: number }; initial?: PatternResponse; grading?: SendState }) {
  const [status, setStatus] = useState<Status>({ kind: initial ? "saved" : "empty" });
  const [answers, setAnswers] = useState<PatternResponse>(initial ?? {});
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

  function onResponse(next: PatternResponse) {
    setAnswers(next);
    unsaved.current = next;
    setStatus({ kind: "waiting" });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void latestSave.current(), WAIT);
  }

  async function send() {
    // Sending saves too, so a save that is still waiting is not needed. One already on its way must land first.
    clearTimeout(timer.current);
    unsaved.current = null;
    while (saving.current) await new Promise((resolve) => setTimeout(resolve, 100));
    const result = await sendEntryAction({ subject: lesson.subject, lessonId: lesson.id, version: lesson.version, blockId: block.id, answers })
      .catch(() => ({ ok: false, message: "Your answer was not sent. It is still on this page, so please try again." }) as const);
    if (!result.ok) {
      unsaved.current ??= answers;
      void save();
    } else if (!unsaved.current) {
      setStatus({ kind: "saved" });
    }
    return result;
  }

  const hooks = { onResponse, initial };
  return (
    <div>
      {block.type === "teaching-pattern" ? <TeachingPattern block={block} {...hooks} /> : block.type === "question" ? <LessonQuestion {...block} {...hooks} /> : <RealWorldExercise {...block} {...hooks} />}
      <div className="flex min-h-9 flex-wrap items-center gap-3 pt-2 text-sm text-muted-foreground">
        <p role="status">{status.kind === "waiting" ? "Saving…" : status.kind === "saved" ? "Saved" : status.kind === "error" ? <span className="text-error">{status.message}</span> : null}</p>
        {status.kind === "error" ? <Button size="sm" variant="outline" onClick={() => { setStatus({ kind: "waiting" }); void save(); }}>Try again</Button> : null}
      </div>
      {grading ? <SendAnswer {...grading} empty={readableResponse(block, answers).length === 0} changed={!grading.sent || !grading.sent.current || !sameEntry(grading.sent.answers, workOnly(answers))} send={send} /> : null}
    </div>
  );
}

function SendAnswer({ mayGrade, sent, empty, changed, send }: SendState & { empty: boolean; changed: boolean; send: () => Promise<{ ok: true } | { ok: false; message: string }> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (!mayGrade) {
    return (
      <p className="max-w-[66ch] text-sm">
        A teacher can grade this answer. First turn on “Let David review my work” in <Link href="/study/settings" className="font-semibold text-primary underline underline-offset-4">Settings</Link>.
      </p>
    );
  }
  const date = sent ? <time dateTime={sent.sentAt} suppressHydrationWarning>{new Date(sent.sentAt).toLocaleDateString()}</time> : null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {changed ? (
        <Button disabled={pending || empty} onClick={() => startTransition(async () => { const result = await send(); setProblem(result.ok ? null : result.message); })}>
          {pending ? "Sending…" : sent ? "Send this new answer" : "Send for grading"}
        </Button>
      ) : null}
      <p role="status" className="max-w-[66ch]">
        {problem ? <span className="text-error">{problem}</span>
          : !sent ? "Your teacher grades this one."
          : !sent.current ? <>This question has changed since you sent your answer on {date}.</>
          : changed ? <>You changed your answer after you sent it on {date}.</>
          : sent.graded ? <>Sent on {date}, and graded. To improve it, change your answer and send it again.</>
          : <>Sent on {date}. Your teacher hasn’t graded it yet.</>}
      </p>
    </div>
  );
}
