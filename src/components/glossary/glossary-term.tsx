"use client";

import { Popover } from "radix-ui";
import { useRef, useState } from "react";
import { wordAnchor } from "@/lib/glossary/logic";

/**
 * Inline definition trigger. A button (it opens a definition, it does not
 * navigate). Opens on click/tap, Enter/Space, or mouse hover; closes on
 * Escape, outside tap, or the Close button. type="button" so it can never
 * submit a form. Definition text is rendered as plain text, never as HTML.
 */
export function GlossaryTerm({ text, term, definition, more }: { text: string; term: string; definition: string; /** The word has other meanings, which the glossary lists. */ more?: boolean }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hoverOpen = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    setOpen(true);
  };
  const hoverClose = () => {
    if (pinned.current) return;
    hoverTimer.current = setTimeout(() => setOpen(false), 150);
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        // Radix calls this for Escape, outside tap, and the trigger itself.
        if (!next) pinned.current = false;
        else pinned.current = true;
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline cursor-help rounded-sm p-0 align-baseline text-inherit underline decoration-primary/70 decoration-dotted decoration-2 underline-offset-4 [font:inherit] hover:decoration-primary hover:decoration-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          aria-label={`${text}: show definition`}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") hoverOpen();
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") hoverClose();
          }}
        >
          {text}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 max-w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-lg"
          onPointerEnter={hoverOpen}
          onPointerLeave={hoverClose}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <p className="font-heading text-lg font-semibold text-foreground">{term}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-foreground">{definition}</p>
          {more ? (
            <a href={`/study/glossary#${wordAnchor(term)}`} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4">
              Its other meanings<span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
          <Popover.Close
            className="mt-3 flex min-h-11 cursor-pointer items-center rounded-xl border border-border bg-secondary px-4 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
            aria-label={`Close definition of ${term}`}
          >
            Close
          </Popover.Close>
          <Popover.Arrow className="fill-popover" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
