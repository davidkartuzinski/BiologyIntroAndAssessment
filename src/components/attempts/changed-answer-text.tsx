import type { Question } from "@/content/schema.ts";
import { AnswerText } from "@/components/attempts/attempt-history";
import type { AttemptSummary } from "@/lib/attempts/store";
import { PEN } from "@/components/ruled";
import { cn } from "@/lib/utils";
import { hasChanges, wordDiff, type DiffSegment } from "@/lib/attempts/word-diff";

const addedClass = "rounded-sm bg-success-surface px-1 italic text-success-foreground no-underline";
const removedClass = "rounded-sm bg-error-surface px-1 text-error-foreground line-through decoration-2";

function Marked({ segments }: { segments: DiffSegment[] }) {
  // React escapes the text, so learner input is rendered safely.
  return (
    <span className={cn("block whitespace-pre-wrap", PEN)}>
      {segments.map((segment, index) =>
        segment.type === "same" ? (
          <span key={index}>{segment.text}</span>
        ) : segment.type === "added" ? (
          <ins key={index} className={addedClass}>
            <span className="sr-only">[added: </span>
            {segment.text}
            <span className="sr-only">]</span>
          </ins>
        ) : (
          <del key={index} className={removedClass}>
            <span className="sr-only">[deleted: </span>
            {segment.text}
            <span className="sr-only">]</span>
          </del>
        ),
      )}
    </span>
  );
}

/**
 * Reviewer-only rendering of an answer, marking wording changed since the
 * immediately preceding submitted attempt. Display only; stored text is untouched.
 */
export function ChangedAnswerText({ attempt, previous, question }: { attempt: AttemptSummary; previous: AttemptSummary | undefined; question: Question }) {
  if (!previous) return <AnswerText attempt={attempt} question={question} />;

  const fields =
    question.parts.length === 0
      ? [{ id: "text", label: null as string | null, segments: wordDiff(previous.answer.text, attempt.answer.text), empty: !attempt.answer.text }]
      : question.parts.map((part) => ({
          id: part.id,
          label: `${part.label}. ${part.prompt}`,
          segments: wordDiff(previous.answer.parts[part.id] ?? "", attempt.answer.parts[part.id] ?? ""),
          empty: !attempt.answer.parts[part.id] && !previous.answer.parts[part.id],
        }));

  if (!fields.some((field) => hasChanges(field.segments))) return <AnswerText attempt={attempt} question={question} />;

  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground" aria-label="Legend for changes since the previous attempt">
        <span>Changes since attempt {previous.attemptNumber}:</span>
        <ins className={addedClass}>Added wording</ins>
        <del className={removedClass}>Deleted wording</del>
      </p>
      {question.parts.length === 0 ? (
        <div>{fields[0].empty && !hasChanges(fields[0].segments) ? "(no written answer)" : <Marked segments={fields[0].segments} />}</div>
      ) : (
        <dl className="space-y-3">
          {fields.map((field) => (
            <div key={field.id} className="space-y-1">
              <dt className="text-sm font-semibold">{field.label}</dt>
              <dd>{field.empty ? "(blank)" : <Marked segments={field.segments} />}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
