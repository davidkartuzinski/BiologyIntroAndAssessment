"use client";

import { ConceptAssociations, BreakItIntoParts, SequenceIt } from "@/components/teaching-patterns/ordering-patterns";
import { LookAtItClosely, PerformAndReport, RepeatAfterMe, TalkingHeads } from "@/components/teaching-patterns/practise-patterns";
import { AWalkThrough, CompareAndContrast, ExplainItToSomeone, GoodJudgement, MakeAProblem, ProveItRightOrWrong, WhatIsFalse } from "@/components/teaching-patterns/reasoning-patterns";
import { LearnTheWordsFirst } from "@/components/teaching-patterns/learn-the-words-first";
import { PatternContext, useOwnAnswers, type PatternHooks } from "@/components/teaching-patterns/frame";
import { stillToDo } from "@/content/teaching-patterns/done.ts";
import type { TeachingPatternBlock } from "@/content/teaching-patterns/schema.ts";

export {
  AWalkThrough,
  BreakItIntoParts,
  CompareAndContrast,
  ConceptAssociations,
  ExplainItToSomeone,
  GoodJudgement,
  LearnTheWordsFirst,
  LookAtItClosely,
  MakeAProblem,
  PerformAndReport,
  ProveItRightOrWrong,
  RepeatAfterMe,
  SequenceIt,
  TalkingHeads,
  WhatIsFalse,
};

/** A lesson block's pattern, with "Mark as done" below it. "Learn the words first" has its own button. */
export function TeachingPattern({ block, ...hooks }: { block: TeachingPatternBlock } & PatternHooks) {
  const state = useOwnAnswers(hooks);
  if (block.pattern === "learn-the-words-first") return <LearnTheWordsFirst {...block.props} {...hooks} />;
  return <PatternContext value={{ ...state, todo: stillToDo(block, state.answers) }}><Pattern block={block} {...hooks} /></PatternContext>;
}

/** Renders the component a lesson block names. The switch keeps each pattern's props type-checked. */
function Pattern({ block, ...hooks }: { block: TeachingPatternBlock } & PatternHooks) {
  switch (block.pattern) {
    case "repeat-after-me":
      return <RepeatAfterMe {...block.props} {...hooks} />;
    case "look-at-it-closely":
      return <LookAtItClosely {...block.props} {...hooks} />;
    case "talking-heads":
      return <TalkingHeads {...block.props} {...hooks} />;
    case "prove-it-right-or-wrong":
      return <ProveItRightOrWrong {...block.props} {...hooks} />;
    case "compare-and-contrast":
      return <CompareAndContrast {...block.props} {...hooks} />;
    case "sequence-it":
      return <SequenceIt {...block.props} {...hooks} />;
    case "what-is-false":
      return <WhatIsFalse {...block.props} {...hooks} />;
    case "learn-the-words-first":
      return <LearnTheWordsFirst {...block.props} {...hooks} />;
    case "a-walk-through":
      return <AWalkThrough {...block.props} {...hooks} />;
    case "explain-it-to-someone":
      return <ExplainItToSomeone {...block.props} {...hooks} />;
    case "perform-and-report":
      return <PerformAndReport {...block.props} {...hooks} />;
    case "concept-associations":
      return <ConceptAssociations {...block.props} {...hooks} />;
    case "make-a-problem":
      return <MakeAProblem {...block.props} {...hooks} />;
    case "good-judgement":
      return <GoodJudgement {...block.props} {...hooks} />;
    case "break-it-into-parts":
      return <BreakItIntoParts {...block.props} {...hooks} />;
  }
}
