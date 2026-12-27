import { ConceptAssociations, BreakItIntoParts, SequenceIt } from "@/components/teaching-patterns/ordering-patterns";
import { LearnTheWordsFirst, LookAtItClosely, PerformAndReport, RepeatAfterMe, TalkingHeads } from "@/components/teaching-patterns/practise-patterns";
import { AWalkThrough, CompareAndContrast, ExplainItToSomeone, GoodJudgement, MakeAProblem, ProveItRightOrWrong, WhatIsFalse } from "@/components/teaching-patterns/reasoning-patterns";
import type { PatternHooks } from "@/components/teaching-patterns/frame";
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

/** Renders the component a lesson block names. The switch keeps each pattern's props type-checked. */
export function TeachingPattern({ block, onResponse }: { block: TeachingPatternBlock } & PatternHooks) {
  switch (block.pattern) {
    case "repeat-after-me":
      return <RepeatAfterMe {...block.props} onResponse={onResponse} />;
    case "look-at-it-closely":
      return <LookAtItClosely {...block.props} onResponse={onResponse} />;
    case "talking-heads":
      return <TalkingHeads {...block.props} onResponse={onResponse} />;
    case "prove-it-right-or-wrong":
      return <ProveItRightOrWrong {...block.props} onResponse={onResponse} />;
    case "compare-and-contrast":
      return <CompareAndContrast {...block.props} onResponse={onResponse} />;
    case "sequence-it":
      return <SequenceIt {...block.props} onResponse={onResponse} />;
    case "what-is-false":
      return <WhatIsFalse {...block.props} onResponse={onResponse} />;
    case "learn-the-words-first":
      return <LearnTheWordsFirst {...block.props} onResponse={onResponse} />;
    case "a-walk-through":
      return <AWalkThrough {...block.props} onResponse={onResponse} />;
    case "explain-it-to-someone":
      return <ExplainItToSomeone {...block.props} onResponse={onResponse} />;
    case "perform-and-report":
      return <PerformAndReport {...block.props} onResponse={onResponse} />;
    case "concept-associations":
      return <ConceptAssociations {...block.props} onResponse={onResponse} />;
    case "make-a-problem":
      return <MakeAProblem {...block.props} onResponse={onResponse} />;
    case "good-judgement":
      return <GoodJudgement {...block.props} onResponse={onResponse} />;
    case "break-it-into-parts":
      return <BreakItIntoParts {...block.props} onResponse={onResponse} />;
  }
}
