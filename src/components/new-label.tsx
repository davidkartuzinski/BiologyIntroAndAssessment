/**
 * The one "new" marker used everywhere (messages, feedback, placement results,
 * answers awaiting review): a red pill matching the red menu dot, with text,
 * so it never relies on colour alone.
 */
export function NewLabel({ children = "New" }: { children?: React.ReactNode }) {
  return <span className="inline-flex w-fit items-center rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">{children}</span>;
}

/** Outline for a new item's box, used together with NewLabel. */
export const NEW_OUTLINE = "ring-2 ring-red-500 ring-offset-1";
