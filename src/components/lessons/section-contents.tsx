import type { ReactNode } from "react";

export type ContentsItem = { id: string; text: string };

function Links({ items }: { items: ContentsItem[] }) {
  return (
    <ol>
      {items.map((item) => (
        <li key={item.id}>
          <a href={`#${item.id}`} className="block py-1.5 text-muted-foreground hover:text-primary hover:underline">{item.text}</a>
        </li>
      ))}
    </ol>
  );
}

/** The start of a lesson page, with "In this section" beside it, or folded above it on a narrow page. */
export function WithContents({ items, children }: { items: ContentsItem[]; children: ReactNode }) {
  return (
    <div className="gap-11 @min-[56rem]/margin:grid @min-[56rem]/margin:w-[56.25rem] @min-[56rem]/margin:grid-cols-[40rem_13.5rem]">
      <details className="mb-8 border-y border-border text-xs @min-[56rem]/margin:hidden">
        <summary className="cursor-pointer py-2.5 font-semibold">In this section</summary>
        <nav aria-label="In this section" className="pb-3"><Links items={items} /></nav>
      </details>
      <div className="space-y-10">{children}</div>
      <nav aria-label="In this section" className="hidden text-xs @min-[56rem]/margin:block">
        <p className="mb-1 font-bold">In this section</p>
        <Links items={items} />
      </nav>
    </div>
  );
}
