import Link from "next/link";
import type { Reply } from "@/lib/replies/logic";
import { NewLabel } from "@/components/new-label";
import { unreadReplies } from "@/lib/replies/logic";

export type PlacementConversation = { questionId: string; label: string; href: string; messages: number; unread: number };

/** Placement Test message threads, as links to where each thread is shown next to its question. */
export function placementConversations(
  replies: Reply[],
  viewerId: string,
  reads: Map<string, string>,
  labelFor: (questionId: string) => string,
  hrefFor: (questionId: string) => string,
): PlacementConversation[] {
  const ids = [...new Set(replies.filter((reply) => reply.questionId.startsWith("pt-")).map((reply) => reply.questionId))].sort();
  return ids.map((questionId) => {
    const thread = replies.filter((reply) => reply.questionId === questionId);
    return { questionId, label: labelFor(questionId), href: hrefFor(questionId), messages: thread.length, unread: unreadReplies(thread, viewerId, reads.get(questionId)).length };
  });
}

export function PlacementConversations({ items }: { items: PlacementConversation[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs" aria-labelledby="placement-messages-heading">
      <h2 id="placement-messages-heading" className="font-heading text-xl font-semibold">Placement Test</h2>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.questionId} className="flex flex-wrap items-center gap-3">
            <Link href={item.href} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">{item.label}</Link>
            <span className="text-sm text-muted-foreground">{item.messages} message{item.messages === 1 ? "" : "s"}</span>
            {item.unread ? <NewLabel>{item.unread} new message{item.unread === 1 ? "" : "s"}</NewLabel> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
