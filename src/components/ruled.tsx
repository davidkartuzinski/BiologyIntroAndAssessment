import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * The Margin look for anything a student does inside a lesson: a ruled section
 * whose name and hint sit in the page margin. On a narrow page the note moves
 * above the section. Only <PageShell layout="margin"> makes room for it.
 */

export function MarginNote({ kind, children, className }: { kind: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("text-xs text-muted-foreground @min-[56rem]/margin:absolute @min-[56rem]/margin:top-4 @min-[56rem]/margin:left-[calc(100%+2.75rem)] @min-[56rem]/margin:w-54", className)}>
      <p className="font-bold text-primary">{kind}</p>
      {children}
    </div>
  );
}

export function Ruled({ kind, hint, className, children, ...section }: { kind?: string; hint?: ReactNode } & React.ComponentProps<"section">) {
  return (
    <section className={cn("relative space-y-5 border-t-2 border-b border-t-foreground border-b-border pt-4 pb-7", className)} {...section}>
      {kind ? <MarginNote kind={kind}>{hint ? <p>{hint}</p> : null}</MarginNote> : null}
      {children}
    </section>
  );
}

/** Lined paper and blue pen, for what a student writes. */
export const PEN = "ruled-lines font-serif text-primary";

/** The same for a text box. */
export const PEN_BOX = `${PEN} min-h-27 rounded-none border-0 border-b border-input bg-transparent px-1 py-0`;
