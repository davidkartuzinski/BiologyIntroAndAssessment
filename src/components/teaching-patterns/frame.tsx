"use client";

import type { z } from "zod";
import { Check } from "lucide-react";
import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { PEN_BOX, Ruled } from "@/components/ruled";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DONE } from "@/content/teaching-patterns/responses.ts";
import type { imageSchema } from "@/content/teaching-patterns/schema.ts";
import { imageSrc } from "@/lib/lessons/images";

/** What the learner has entered so far, keyed by field. */
export type PatternResponse = Record<string, string>;

/**
 * Every pattern accepts these beside its own props. Pass onResponse to save answers, and initial to put saved ones back.
 * Pass sentencesKey to keep the sentences for new words in the student's own browser (src/lib/lessons/sentences.ts).
 */
export type PatternHooks = { onResponse?: (response: PatternResponse) => void; initial?: PatternResponse; sentencesKey?: string };

export type PatternAnswers = { answers: PatternResponse; setAnswer: (key: string, value: string) => void; /** For more than one field at once. */ setAnswers: (change: PatternResponse) => void };

/** The answers of the pattern around a component, so that its "Mark as done" sees them too, and what is still to do. */
export const PatternContext = createContext<(PatternAnswers & { todo: string[] }) | null>(null);

export function useOwnAnswers({ onResponse, initial }: PatternHooks): PatternAnswers {
  const [answers, setAll] = useState<PatternResponse>(initial ?? {});
  const setAnswers = (change: PatternResponse) => {
    const next = { ...answers, ...change };
    setAll(next);
    onResponse?.(next);
  };
  return { answers, setAnswer: (key, value) => setAnswers({ [key]: value }), setAnswers };
}

export function usePatternAnswers(hooks: PatternHooks): PatternAnswers {
  const own = useOwnAnswers(hooks);
  return useContext(PatternContext) ?? own;
}

/** The student, or the person helping them, marks the pattern as done after the minimum in done.ts. */
function MarkDone() {
  const pattern = useContext(PatternContext);
  if (!pattern) return null;
  const { answers, setAnswer, todo } = pattern;
  if (answers[DONE] && todo.length === 0) {
    return (
      <div role="status" className="flex flex-wrap items-center gap-4">
        <p className="flex items-center gap-2 font-semibold text-foreground"><Check aria-hidden className="size-5 text-primary" />Done</p>
        <Button variant="outline" size="sm" onClick={() => setAnswer(DONE, "")}>Undo</Button>
      </div>
    );
  }
  return (
    <div role="status" className="space-y-2">
      <Button disabled={todo.length > 0} onClick={() => setAnswer(DONE, "yes")}>Mark as done</Button>
      {todo.length > 0 ? (
        <div className="text-sm text-muted-foreground">
          <p>Still to do:</p>
          <ul className="list-disc pl-5">{todo.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      ) : null}
    </div>
  );
}

/** One line in the margin that says what kind of thinking each pattern asks for. */
const HINTS: Record<string, string> = {
  "Repeat after me": "Say it, hide it, then say it again.",
  "Look at it closely": "Notice what is really there before you explain it.",
  "Talking heads": "Learn it by saying it to someone.",
  "Prove it right or wrong": "Argue both sides, then decide.",
  "Compare and contrast": "Say how two things are alike, then how they differ.",
  "Sequence it": "Put the steps in the order they happen.",
  "What is false": "Find the mistake and say what is true.",
  "Learn the words first": "Know the words before you meet them in the lesson.",
  "A walk through": "Start with the main steps, then fill in the detail.",
  "Explain it to someone": "If a friend can follow you, you have understood it.",
  "Perform and report": "Do it, and let someone tell you what they saw.",
  "Concept associations": "Decide what belongs together, and why.",
  "Make a problem": "Write a problem of your own, then solve it.",
  "Good judgement": "Choose what to do, and give your reason.",
  "Break it into parts": "Split a big task into small ones.",
};

/** The shared outer frame. All colours, fonts and corners come from theme variables. */
export function PatternFrame({ name, title, instruction, practice, children }: { name: string; title: string; instruction?: string; practice?: boolean; children: ReactNode }) {
  const headingId = useId();
  return (
    <Ruled kind={name} hint={HINTS[name]} aria-labelledby={headingId} data-teaching-pattern={name}>
      <header className="space-y-2.5">
        <h4 id={headingId} className="font-heading text-2xl font-medium text-foreground">{title}</h4>
        {instruction ? <p className="max-w-[66ch] leading-relaxed text-foreground">{instruction}</p> : null}
      </header>
      {children}
      <MarkDone />
      {practice ? <p className="text-sm text-muted-foreground">This is a practice space. What you enter here is not saved.</p> : null}
    </Ruled>
  );
}

export function AnswerField({ label, help, value, onChange, rows = 2 }: { label: string; help?: string; value: string | undefined; onChange: (value: string) => void; rows?: number }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block font-semibold text-foreground">{label}</label>
      {help ? <p id={`${id}-help`} className="text-sm text-muted-foreground">{help}</p> : null}
      <Textarea id={id} aria-describedby={help ? `${id}-help` : undefined} rows={rows} className={PEN_BOX} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

export function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function ChoiceField({ legend, name, options, value, onChange }: { legend: string; name: string; options: { id: string; text: string }[]; value: string | undefined; onChange: (id: string) => void }) {
  const group = `${useId()}-${name}`;
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 font-semibold text-foreground">{legend}</legend>
      {options.map((option) => (
        <label key={option.id} className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="radio" name={group} className="size-5 shrink-0 accent-primary" checked={value === option.id} onChange={() => onChange(option.id)} />
          <span>{option.text}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function CreditedImage({ image, caption }: { image: z.infer<typeof imageSchema>; caption?: React.ReactNode }) {
  const { title, author, sourceUrl, licence } = image.credit;
  return (
    <figure className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- lesson images come from any https host, which next/image would need listed in advance */}
      <img src={imageSrc(image.url)} alt={image.alt} loading="lazy" referrerPolicy="no-referrer" className="max-h-[28rem] w-full rounded-xl border border-border object-contain" />
      <figcaption className="space-y-1">
        {caption ? <p>{caption}</p> : null}
        <p className="text-sm text-muted-foreground">
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{title}<span className="sr-only"> (opens in a new tab)</span></a>
          {author ? `, ${author}` : ""}, {licence}
        </p>
      </figcaption>
    </figure>
  );
}
