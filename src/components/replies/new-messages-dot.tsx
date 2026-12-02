import { newMessagesLabel } from "@/components/nav/nav-config";

/**
 * Red dot shown when the signed-in person has unread messages. The dot is
 * decorative; the visually hidden text is what screen readers announce as
 * part of the link or button name. Renders nothing when there are none.
 */
export function NewMessagesDot({ count }: { count: number | undefined }) {
  if (!newMessagesLabel(count)) return null;
  return (
    <span
      aria-hidden
      data-new-messages-dot
      className="inline-block size-3 shrink-0 rounded-full border-2 border-background bg-red-600 ring-2 ring-red-500/35 dark:bg-red-500 dark:ring-red-400/45"
    />
  );
}

export function NewMessagesText({ count }: { count: number | undefined }) {
  const label = newMessagesLabel(count);
  return label ? <span className="sr-only">, {label}</span> : null;
}
