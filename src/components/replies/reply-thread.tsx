"use client";

import { MessagesSquare } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { markRepliesReadAction, sendReplyAction, type ReplyActionResult } from "@/app/study/reply-actions";
import { StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { NEW_OUTLINE, NewLabel } from "@/components/new-label";
import { MarkReadButton } from "@/components/placement/mark-read-button";
import { MAX_REPLY_CHARS, type ThreadView } from "@/lib/replies/logic";

export type ReplyThreadProps = {
  learnerId: string;
  questionId: string;
  /** Latest submitted attempt shown beside the thread, recorded as context. */
  attemptId: string | null;
  view: ThreadView;
  /** "Reply to feedback" for the learner, "Reply to Lauren" for the reviewer. */
  label: string;
  intro: string;
};

/**
 * A conversation about one question, kept apart from the answer box. Sending
 * a reply never creates an attempt or changes a review, status or the queue.
 * Text is rendered by React (escaped) with line breaks kept.
 */
export function ReplyThread(props: ReplyThreadProps) {
  // A thread with new messages opens by itself so they are seen at once.
  const [open, setOpen] = useState(props.view.unread > 0);
  const [body, setBody] = useState("");
  const [result, setResult] = useState<ReplyActionResult>(null);
  const [pending, startTransition] = useTransition();
  const markedUpTo = useRef<string | null>(null);
  // Messages that were new when this page was shown stay marked "New" for this visit,
  // even after opening the thread records them as read.
  const [firstSeenNew] = useState(() => new Set(props.view.items.filter((item) => item.isNew).map((item) => item.id)));
  const isNew = (item: ThreadView["items"][number]) => item.isNew || (!props.questionId.startsWith("pt-") && firstSeenNew.has(item.id));
  const id = `reply-${props.questionId}-${props.learnerId.slice(-6)}`;
  const { view } = props;
  // Placement Test threads stay new until "Mark as read" is pressed; opening them changes nothing.
  const manualRead = props.questionId.startsWith("pt-");

  // Opening the thread clears its "new" indicator, including replies that arrive while it is open.
  useEffect(() => {
    if (manualRead || !open || view.unread === 0 || !view.latestAt || markedUpTo.current === view.latestAt) return;
    markedUpTo.current = view.latestAt;
    void markRepliesReadAction(props.learnerId, props.questionId, view.latestAt);
  }, [manualRead, open, view.unread, view.latestAt, props.learnerId, props.questionId]);

  function send() {
    startTransition(async () => {
      const form = new FormData();
      form.set("learnerId", props.learnerId);
      form.set("questionId", props.questionId);
      if (props.attemptId) form.set("attemptId", props.attemptId);
      form.set("body", body);
      try {
        const next = await sendReplyAction(result, form);
        setResult(next);
        if (next?.ok) setBody("");
      } catch (error) {
        // The request itself failed (for example a page left open while the app restarted): say so, keep the text.
        console.error("[reply-thread] send failed before reaching the server", error);
        setResult({ ok: false, message: "Your message was not sent. Reload the page and try again — your message is still in the box." });
      }
    });
  }

  const tooLong = body.length > MAX_REPLY_CHARS;

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-2xl border-2 border-info-border bg-info-surface/70 p-4 text-foreground"
    >
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2.5 font-semibold text-info-foreground">
        <MessagesSquare className="size-5 shrink-0" aria-hidden />
        <span>{props.label}</span>
        <span className="text-sm font-normal text-muted-foreground">
          {view.items.length === 0 ? "· no messages yet" : `· ${view.items.length} message${view.items.length === 1 ? "" : "s"}`}
        </span>
        {view.unread > 0 ? <NewLabel>{view.unread} new message{view.unread === 1 ? "" : "s"}</NewLabel> : null}
      </summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-muted-foreground">{props.intro}</p>
        {manualRead && view.unread > 0 ? (
          <MarkReadButton
            learnerId={props.learnerId}
            items={view.items.filter((item) => item.isNew).map((item) => ({ kind: "reply" as const, itemId: item.id }))}
            label={view.unread === 1 ? "Mark message as read" : "Mark messages as read"}
          />
        ) : null}
        {view.items.length > 0 ? (
          <ol className="space-y-3" aria-label="Messages, oldest first">
            {view.items.map((item) => (
              <li key={item.id} className={`rounded-xl border border-border bg-surface-elevated p-4 text-foreground shadow-2xs ${item.mine ? "sm:ml-8" : "sm:mr-8"} ${isNew(item) ? NEW_OUTLINE : ""}`}>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  {isNew(item) ? <NewLabel>New message</NewLabel> : null}
                  <span className="font-semibold text-foreground">{item.senderLabel}</span> · {item.sentAt}
                  {item.attemptNumber ? ` · about attempt ${item.attemptNumber}` : ""}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words">{item.body}</p>
              </li>
            ))}
          </ol>
        ) : null}
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <label htmlFor={id} className="block text-sm font-semibold text-foreground">{props.label}</label>
          <Textarea id={id} value={body} onChange={(event) => setBody(event.target.value)} rows={3} aria-describedby={`${id}-count`} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="outline" disabled={pending || tooLong}>
              {pending ? "Sending…" : "Send reply"}
            </Button>
            <span id={`${id}-count`} className={`text-xs ${tooLong ? "font-semibold text-error-foreground" : "text-muted-foreground"}`}>
              {body.length.toLocaleString("en-GB")} / {MAX_REPLY_CHARS.toLocaleString("en-GB")} characters
            </span>
          </div>
          {result ? (
            <StatusToast tone={result.ok ? "success" : "error"} role={result.ok ? "status" : "alert"}>
              {result.message}
            </StatusToast>
          ) : null}
        </form>
      </div>
    </details>
  );
}
