import { LEARNER_OUTCOME_MESSAGE } from "@/lib/attempts/logic";
import { NewLabel } from "@/components/new-label";
import Link from "next/link";
import { ReviewStatusBadge } from "@/components/attempts/review-status";
import type { QuestionProgress } from "@/lib/attempts/progress";
import type { ReviewState } from "@/lib/attempts/review-status";

export function rowState(row: QuestionProgress): ReviewState {
  if (row.state === "reviewed") return row.outcome ?? "not_assessed";
  return row.state;
}

export function ProgressTable({ rows, assessmentHref, unread = [], reviewIdByQuestion }: {
  rows: QuestionProgress[];
  assessmentHref: string;
  unread?: string[];
  reviewIdByQuestion: Map<string, string>;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/70 text-foreground">
          <tr>
            <th scope="col" className="px-4 py-3.5 font-semibold">Question</th>
            <th scope="col" className="px-4 py-3.5 font-semibold">Status</th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">Attempts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const reviewId = reviewIdByQuestion.get(row.questionId);
            const isNew = reviewId ? unread.includes(reviewId) : false;
            return (
              <tr key={row.questionId} className="border-t border-border align-top transition-colors hover:bg-muted/30">
                <th scope="row" className="px-4 py-3.5 font-medium">
                  <Link
                    href={`${assessmentHref}#${row.questionId}`}
                    className="inline-flex min-h-11 items-center text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary"
                  >
                    {row.number}. {row.title}
                  </Link>
                </th>
                <td className="space-y-2 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <ReviewStatusBadge state={rowState(row)} prefix={row.state === "reviewed" ? "Reviewed: " : undefined} />
                    {isNew ? <NewLabel>New feedback</NewLabel> : null}
                  </div>
                  {row.state === "reviewed" && row.outcome && LEARNER_OUTCOME_MESSAGE[row.outcome] ? (
                    <p className="text-sm text-foreground">{LEARNER_OUTCOME_MESSAGE[row.outcome]}</p>
                  ) : null}
                  {row.anotherAttemptSuggested ? <p className="text-sm font-semibold text-warning-foreground">Another attempt suggested</p> : null}
                </td>
                <td className="px-4 py-3.5 text-right font-mono tabular-nums text-muted-foreground">{row.attempts}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
