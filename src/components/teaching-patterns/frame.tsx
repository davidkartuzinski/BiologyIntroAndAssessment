"use client";

import type { z } from "zod";
import { useId, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import type { imageSchema } from "@/content/teaching-patterns/schema.ts";

/** What the learner has entered so far, keyed by field. */
export type PatternResponse = Record<string, string>;

/** Every pattern accepts this beside its own props. Pass it to save answers. */
export type PatternHooks = { onResponse?: (response: PatternResponse) => void };

export function usePatternAnswers(onResponse: PatternHooks["onResponse"]) {
  const [answers, setAnswers] = useState<PatternResponse>({});
  const setAnswer = (key: string, value: string) => {
    const next = { ...answers, [key]: value };
    setAnswers(next);
    onResponse?.(next);
  };
  return { answers, setAnswer };
}

/** The shared outer box. All colours, fonts and corners come from theme variables. */
export function PatternFrame({ name, title, instruction, practice, children }: { name: string; title: string; instruction?: string; practice?: boolean; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} data-teaching-pattern={name} className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-2xs sm:p-6">
      <header className="space-y-2.5">
        <Badge variant="info">{name}</Badge>
        <h4 id={headingId} className="font-heading text-xl font-semibold text-foreground">{title}</h4>
        {instruction ? <p className="max-w-[66ch] leading-relaxed text-foreground">{instruction}</p> : null}
      </header>
      {children}
      {practice ? <p className="text-sm text-muted-foreground">This is a practice space. What you enter here is not saved.</p> : null}
    </section>
  );
}

export function AnswerField({ label, help, value, onChange, rows = 2 }: { label: string; help?: string; value: string | undefined; onChange: (value: string) => void; rows?: number }) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block font-semibold text-foreground">{label}</label>
      {help ? <p id={`${id}-help`} className="text-sm text-muted-foreground">{help}</p> : null}
      <Textarea id={id} aria-describedby={help ? `${id}-help` : undefined} rows={rows} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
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

export function CreditedImage({ image, caption }: { image: z.infer<typeof imageSchema>; caption?: string }) {
  const { title, author, sourceUrl, licence } = image.credit;
  return (
    <figure className="space-y-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- lesson images come from any https host, which next/image would need listed in advance */}
      <img src={image.url} alt={image.alt} loading="lazy" referrerPolicy="no-referrer" className="max-h-[28rem] w-full rounded-xl border border-border object-contain" />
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
