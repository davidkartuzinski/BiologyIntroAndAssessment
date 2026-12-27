import type { LessonFile } from "@/lib/lessons/format";

type Coaching = NonNullable<LessonFile["private"]["coaching"]>[number];

/** What a Live Coach will be told about one block. Teacher only. */
export function CoachGuidance({ entry }: { entry: Coaching }) {
  return (
    <div className="space-y-2 border-t border-warning-border pt-4">
      <p className="font-semibold">For the Live Coach: <a href={`#${entry.blockId}`} className="underline underline-offset-4">{entry.blockId}</a></p>
      <p className="font-semibold">If the topic is new to them</p>
      {entry.simpleExplanation.map((paragraph, index) => <p key={index} className="whitespace-pre-line">{paragraph}</p>)}
      <p className="font-semibold">If they know the topic</p>
      {entry.expertExplanation.map((paragraph, index) => <p key={index} className="whitespace-pre-line">{paragraph}</p>)}
      <p className="font-semibold">Listen for</p>
      <ul className="list-disc pl-6">{entry.listenFor.map((point) => <li key={point}>{point}</li>)}</ul>
    </div>
  );
}
