/**
 * Pure helpers for reply threads (one per learner and question). No I/O, so
 * they are unit-tested directly. A reply is a message, never an answer: nothing
 * here reads or produces attempts, reviews, queue items or progress.
 */

export const MAX_REPLY_CHARS = 4000;
export const REPLY_TIME_ZONE = "Asia/Kuala_Lumpur";

export type ReplyRole = "learner" | "reviewer";

export type Reply = {
  id: string;
  learnerId: string;
  questionId: string;
  senderId: string;
  senderRole: ReplyRole;
  body: string;
  attemptId: string | null;
  createdAt: string;
};

export type ReplyCheck = { ok: true; body: string } | { ok: false; message: string };

/** Trims the outer whitespace and keeps line breaks inside the reply. */
export function validateReply(raw: unknown): ReplyCheck {
  const body = typeof raw === "string" ? raw.replace(/\r\n?/g, "\n").trim() : "";
  if (!body) return { ok: false, message: "Write a reply before sending." };
  if (body.length > MAX_REPLY_CHARS) {
    return { ok: false, message: `Replies are limited to ${MAX_REPLY_CHARS.toLocaleString("en-GB")} characters. Yours has ${body.length.toLocaleString("en-GB")}.` };
  }
  return { ok: true, body };
}

/**
 * Who may read or write a learner's thread: the learner herself, or a reviewer
 * assigned to her who has her consent (the caller passes reviewableLearners()).
 */
export function canAccessThread(viewer: { userId: string; role: string | null }, learnerId: string, reviewableLearnerIds: string[]) {
  if (!learnerId) return false;
  if (viewer.role === "learner") return viewer.userId === learnerId;
  if (viewer.role === "reviewer") return viewer.userId !== learnerId && reviewableLearnerIds.includes(learnerId);
  return false;
}

/** The sender is always the signed-in person; the browser never chooses it. */
export function replySender(viewer: { userId: string; role: string | null }): { senderId: string; senderRole: ReplyRole } | null {
  return viewer.role === "learner" || viewer.role === "reviewer" ? { senderId: viewer.userId, senderRole: viewer.role } : null;
}

const time = (iso: string) => Date.parse(iso);

/** Replies from the other person that arrived after this person last opened the thread. */
export function unreadReplies(replies: Reply[], viewerId: string, lastReadAt: string | undefined) {
  const seen = lastReadAt ? time(lastReadAt) : -Infinity;
  return replies.filter((reply) => reply.senderId !== viewerId && time(reply.createdAt) > seen);
}

/** Unread count per question for one learner's threads. */
export function unreadByQuestion(replies: Reply[], viewerId: string, reads: Map<string, string>) {
  const counts = new Map<string, number>();
  for (const reply of replies) {
    if (unreadReplies([reply], viewerId, reads.get(reply.questionId)).length) counts.set(reply.questionId, (counts.get(reply.questionId) ?? 0) + 1);
  }
  return counts;
}

export function formatReplyTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: REPLY_TIME_ZONE }).format(new Date(iso));
}

export type ThreadItem = { id: string; senderLabel: string; mine: boolean; body: string; sentAt: string; attemptNumber: number | null; isNew: boolean };
export type ThreadView = { items: ThreadItem[]; unread: number; latestAt: string | null };

/**
 * What one person sees of one thread, in time order. Only reply fields are
 * used, so nothing else (such as private marking guidance) can appear in it.
 */
export function buildThreadView(
  replies: Reply[],
  viewerId: string,
  lastReadAt: string | undefined,
  names: Map<string, string>,
  attemptNumbers: Map<string, number>,
): ThreadView {
  const ordered = [...replies].sort((a, b) => time(a.createdAt) - time(b.createdAt));
  const unread = new Set(unreadReplies(replies, viewerId, lastReadAt).map((reply) => reply.id));
  return {
    items: ordered.map((reply) => ({
      id: reply.id,
      senderLabel: reply.senderId === viewerId ? "You" : (names.get(reply.senderId) ?? (reply.senderRole === "reviewer" ? "Your reviewer" : "Learner")),
      mine: reply.senderId === viewerId,
      body: reply.body,
      sentAt: formatReplyTime(reply.createdAt),
      attemptNumber: reply.attemptId ? (attemptNumbers.get(reply.attemptId) ?? null) : null,
      isNew: unread.has(reply.id),
    })),
    unread: unread.size,
    latestAt: ordered.at(-1)?.createdAt ?? null,
  };
}

/** Moves a read marker forward only, so an older page can never mark newer replies as unread again. */
export function nextReadMarker(current: string | undefined, upTo: string, now = Date.now()) {
  if (typeof upTo !== "string" || Number.isNaN(time(upTo))) return null;
  const target = Math.min(time(upTo), now); // never marks replies that do not exist yet
  return current && time(current) >= target ? null : new Date(target).toISOString();
}
