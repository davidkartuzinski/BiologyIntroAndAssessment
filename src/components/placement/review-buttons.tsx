"use client";

import { confirmMatchesAction, reopenChapterAction, setChapterVisibilityAction, setResultVisibilityAction } from "@/app/study/placement-review-actions";
import { ConfirmButton } from "@/components/placement/chapter-buttons";

/** Reviewer-only chapter controls. Never import from learner pages. */

export function ConfirmMatchesButton({ learnerId, chapter, count }: { learnerId: string; chapter: number; count: number }) {
  return (
    <ConfirmButton
      label={`Confirm all that match the key (${count})`}
      confirmLabel={`Confirm ${count} as Correct`}
      warning={`This records ${count} multiple-choice answer${count === 1 ? "" : "s"} that match the key as Correct, and Lauren sees each result (“You answered: right”) straight away. Mismatches and “I don't know” answers are not touched; review them one by one.`}
      action={() => confirmMatchesAction(learnerId, chapter)}
      variant="outline"
    />
  );
}

/** Per-question control: withdraw a visible result, or show a withdrawn one again. Each click adds a history row. */
export function ResultVisibilityButton({ attemptId, visible }: { attemptId: string; visible: boolean }) {
  return visible ? (
    <ConfirmButton
      label="Withdraw result"
      confirmLabel="Yes, hide this result from Lauren"
      warning="Lauren will no longer see this result. The change is recorded; a new review shows it again."
      action={() => setResultVisibilityAction(attemptId, false)}
      variant="outline"
    />
  ) : (
    <ConfirmButton
      label="Show result again"
      confirmLabel="Yes, show it to Lauren"
      warning="Lauren will see only right / wrong / didn't know or the outcome label — never the key or your note."
      action={() => setResultVisibilityAction(attemptId, true)}
      variant="outline"
    />
  );
}

/** Per-learner, per-chapter switch (0010). Each click adds a history row. */
export function ChapterVisibilityButton({ learnerId, learnerName, chapter, visible }: { learnerId: string; learnerName: string; chapter: number; visible: boolean }) {
  return visible ? (
    <ConfirmButton
      label={`Hide from ${learnerName}`}
      confirmLabel={`Yes, hide Chapter ${chapter} from ${learnerName}`}
      warning={`${learnerName} will no longer see this chapter or its results. Her answers and your reviews are kept. Other learners are not affected.`}
      action={() => setChapterVisibilityAction(learnerId, chapter, false)}
      variant="outline"
    />
  ) : (
    <ConfirmButton
      label={`Make visible to ${learnerName}`}
      confirmLabel={`Yes, show Chapter ${chapter} to ${learnerName}`}
      warning={`${learnerName} will see this chapter's questions straight away (and the Placement Test menu item, if this is her first open chapter). No other learner is affected.`}
      action={() => setChapterVisibilityAction(learnerId, chapter, true)}
    />
  );
}

export function ReopenButton({ learnerId, chapter }: { learnerId: string; chapter: number }) {
  return (
    <ConfirmButton
      label="Reopen chapter"
      confirmLabel="Yes, let Lauren change answers"
      warning="Lauren will be able to change her answers and submit again. Earlier attempts and your reviews are kept."
      action={() => reopenChapterAction(learnerId, chapter)}
      variant="outline"
    />
  );
}
