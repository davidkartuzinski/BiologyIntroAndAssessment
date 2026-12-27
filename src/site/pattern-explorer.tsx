"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { patternExamples } from "@/site/pattern-examples";
import { subjects } from "@/site/site";

/**
 * Every Teaching Pattern as a button that opens its example. On a phone the
 * example opens under its name; on a wide screen it opens beside the list.
 */
export function PatternExplorer() {
  const [open, setOpen] = useState<string | null>(patternExamples[0].name);
  const id = useId();
  // Closing a longer example above would push the chosen name off a phone's screen, so hold it still.
  const held = useRef<{ button: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!held.current) return;
    const { button, top } = held.current;
    held.current = null;
    window.scrollBy({ top: button.getBoundingClientRect().top - top, behavior: "instant" });
  }, [open]);

  return (
    <ul className="relative border-t border-border lg:min-h-[44rem] lg:pr-[calc(50%+2.25rem)]">
      {patternExamples.map((example, index) => {
        const selected = open === example.name;
        const subject = subjects.find((candidate) => candidate.id === example.subject);
        return (
          <li key={example.name} className="border-b border-border">
            <button
              type="button"
              aria-expanded={selected}
              aria-controls={`${id}-${index}`}
              className={cn("flex min-h-11 w-full cursor-pointer items-center justify-between gap-4 py-1.5 text-left font-serif text-lg font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring", selected && "text-primary")}
              onClick={(event) => {
                held.current = { button: event.currentTarget, top: event.currentTarget.getBoundingClientRect().top };
                setOpen(example.name);
              }}
            >
              {example.name}
              <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full border border-current", selected && "bg-current")} />
            </button>
            <div id={`${id}-${index}`} hidden={!selected} className="mb-6 border-t-2 border-foreground bg-background px-5 py-6 lg:absolute lg:top-0 lg:right-0 lg:mb-0 lg:w-[calc(50%-2.25rem)] lg:px-8 lg:py-7">
              <p className="text-muted-foreground"><b className="text-foreground">{example.name}</b> in {subject?.name}</p>
              <p className="mt-1 mb-4 font-serif text-2xl font-medium">{example.task}</p>
              <b>A student writes</b>
              <p className="mb-5 bg-[repeating-linear-gradient(transparent_0_35px,var(--border)_35px_36px)] font-serif text-base leading-9 text-primary">{example.student}</p>
              <b className="text-feedback">A real person replies</b>
              <p className="mt-1.5 bg-feedback-surface px-4 py-3 font-serif text-base text-feedback italic">{example.reply}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
