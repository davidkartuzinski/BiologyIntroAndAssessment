"use client";

import { MessagesSquare } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { markRepliesReadAction, sendReplyAction, type ReplyActionResult } from "@/app/study/reply-actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [result, setResult] = useState<ReplyActionResult>(null);
  const [pending, startTransition] = useTransition();
  const markedUpTo = useRef<string | null>(null);
  const id = `reply-${props.questionId}-${props.learnerId.slice(-6)}`;
  const { view } = props;

  // Opening the thread clears its "new" indicator, including replies that arrive while it is open.
  useEffect(() => {
    if (!open || view.unread === 0 || !view.latestAt || markedUpTo.current === view.latestAt) return;
    markedUpTo.current = view.latestAt;
    void markRepliesReadAction(props.learnerId, props.questionId, view.latestAt);
  }, [open, view.unread, view.latestAt, props.learnerId, props.questionId]);

  function send() {
    startTransition(async () => {
      const form = new FormData();
      form.set("learnerId", props.learnerId);
      form.set("questionId", props.questionId);
      if (props.attemptId) form.set("attemptId", props.attemptId);
      form.set("body", body);
      const next = await sendReplyAction(result, form);
      setResult(next);
      if (next?.ok) setBody("");
    });
  }

  const tooLong = body.length > MAX_REPLY_CHARS;

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="rounded-lg border-2 border-violet-300 bg-violet-50/60 p-3 text-violet-950 dark:bg-violet-100"
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-medium">
        <MessagesSquare className="size-4" aria-hidden />
        <span>{props.label}</span>
        <span className="text-sm font-normal">
          {view.items.length === 0 ? "· no messages yet" : `· ${view.items.length} message${view.items.length === 1 ? "" : "s"}`}
        </span>
        {view.unread > 0 ? (
          <span className="rounded-full bg-violet-700 px-2 py-0.5 text-xs font-semibold text-white">
            {view.unread} new repl{view.unread === 1 ? "y" : "ies"}
          </span>
        ) : null}
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-sm">{props.intro}</p>
        {view.items.length > 0 ? (
          <ol className="space-y-2" aria-label="Messages, oldest first">
            {view.items.map((item) => (
              <li key={item.id} className={`rounded-md border bg-background p-2 text-foreground ${item.mine ? "sm:ml-8" : "sm:mr-8"}`}>
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{item.senderLabel}</span> · {item.sentAt}
                  {item.attemptNumber ? ` · about attempt ${item.attemptNumber}` : ""}
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words">{item.body}</p>
              </li>
            ))}
          </ol>
        ) : null}
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <label htmlFor={id} className="block text-sm font-medium">{props.label}</label>
          <Textarea id={id} value={body} onChange={(event) => setBody(event.target.value)} rows={3} aria-describedby={`${id}-count`} className="bg-background text-foreground" />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="outline" disabled={pending || tooLong}>
              {pending ? "Sending…" : "Send reply"}
            </Button>
            <span id={`${id}-count`} className={`text-xs ${tooLong ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
              {body.length.toLocaleString("en-GB")} / {MAX_REPLY_CHARS.toLocaleString("en-GB")} characters
            </span>
          </div>
          {result ? (
            <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-sm" : "text-sm font-medium text-destructive"}>
              {result.message}
            </p>
          ) : null}
        </form>
      </div>
    </details>
  );
}
