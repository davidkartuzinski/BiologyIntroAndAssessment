import type { ReactNode } from "react";
import type { MarkingGuidance } from "@/content/schema.ts";

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1">
      <h3 className="font-sans text-xs font-bold">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

function KeyFrame({ children }: { children: ReactNode }) {
  return (
    <aside aria-labelledby="answer-key" className="space-y-4 border-t-2 border-foreground pt-4 @min-[52rem]/wide:border-t-0 @min-[52rem]/wide:border-l-2 @min-[52rem]/wide:pt-0 @min-[52rem]/wide:pl-6">
      <h2 id="answer-key" className="font-sans text-xs font-bold">What a good answer shows</h2>
      {children ?? <p className="text-sm">No answer has been written for this question yet.</p>}
      <p className="text-xs text-muted-foreground">Only people who grade can see this.</p>
    </aside>
  );
}

/** What the person grading checks the answer against. Render it only on pages behind requireRole("reviewer"). */
export function AnswerKey({ guidance }: { guidance: MarkingGuidance | undefined }) {
  return (
    <KeyFrame>
      {guidance ? (
        <>
          <p className="font-serif">{guidance.evidenceOfUnderstanding}</p>
          <Points title="Take care" items={guidance.cautions} />
          <Points title="Common mistakes" items={guidance.commonMisunderstandings} />
        </>
      ) : null}
    </KeyFrame>
  );
}

/** The same, for a question written in a lesson. */
export function LessonAnswerKey({ marking }: { marking: { modelAnswer: string; keyPoints: string[]; misconceptions: string[] } | undefined }) {
  return (
    <KeyFrame>
      {marking ? (
        <>
          <p className="font-serif whitespace-pre-line">{marking.modelAnswer}</p>
          <Points title="Key points" items={marking.keyPoints} />
          <Points title="Common mistakes" items={marking.misconceptions} />
        </>
      ) : null}
    </KeyFrame>
  );
}
