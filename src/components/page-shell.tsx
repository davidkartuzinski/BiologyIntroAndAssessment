import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Every study page's frame.
 * "margin" is a lesson page: one reading column, with room beside it for notes (src/components/ruled.tsx).
 * "wide" gives the content the full width, for work side by side.
 */
export function PageShell({ eyebrow, title, intro, layout = "column", children }: { eyebrow?: string; title: string; intro?: ReactNode; layout?: "column" | "margin" | "wide"; children: ReactNode }) {
  const lesson = layout === "margin";
  return (
    <main className={cn("mx-auto w-full px-5 py-9 leading-relaxed sm:px-8 sm:py-12", layout === "column" ? "max-w-4xl" : "max-w-[62rem]")}>
      <header className={lesson ? "space-y-1 pb-8" : "space-y-3 border-b border-border/70 pb-6"}>
        {eyebrow ? (
          <p className="text-xs font-medium text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 className={cn("font-heading font-medium tracking-tight text-foreground", lesson ? "text-4xl sm:text-5xl" : "text-3xl sm:text-4xl")}>
          {title}
        </h1>
        {intro ? (
          <div className="max-w-[66ch] text-lg leading-relaxed text-muted-foreground">
            {intro}
          </div>
        ) : null}
      </header>
      {lesson ? (
        <div className="@container/margin">
          <div className="max-w-[40rem] space-y-10">{children}</div>
        </div>
      ) : (
        <div className={layout === "wide" ? "@container/wide space-y-8 pt-6" : "space-y-8 pt-8"}>{children}</div>
      )}
    </main>
  );
}
