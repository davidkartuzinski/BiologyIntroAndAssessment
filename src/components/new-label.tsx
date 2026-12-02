import { Sparkles } from "lucide-react";

/**
 * The one "new" marker used everywhere (messages, feedback, placement results,
 * answers awaiting review): a vivid red pill with BOTH an icon and text label,
 * so it never relies on colour alone and stays clearly visible on every theme.
 */
export function NewLabel({ children = "New" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex min-h-7 w-fit shrink-0 items-center gap-1.5 rounded-full border border-red-700/80 bg-red-600 px-3 py-0.5 text-xs font-bold tracking-tight text-white shadow-2xs dark:border-red-300/60">
      <Sparkles className="size-3.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </span>
  );
}

/** Outline for a new item's box, used together with NewLabel. */
export const NEW_OUTLINE = "ring-2 ring-red-600/85 ring-offset-2 ring-offset-background dark:ring-red-400/90";
