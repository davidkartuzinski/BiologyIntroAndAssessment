import type { ReactNode } from "react";

export function PageShell({ eyebrow, title, intro, children }: { eyebrow?: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-4xl space-y-8 px-5 py-9 leading-relaxed sm:px-8 sm:py-12">
      <header className="space-y-3 border-b border-border/70 pb-6">
        {eyebrow ? (
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {title}
        </h1>
        {intro ? (
          <div className="max-w-[66ch] text-lg leading-relaxed text-muted-foreground">
            {intro}
          </div>
        ) : null}
      </header>
      <div className="space-y-8">{children}</div>
    </main>
  );
}
