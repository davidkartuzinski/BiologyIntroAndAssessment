"use client";

/** Patterns for arguing, comparing, explaining and judging in the learner's own words. */
import { AnswerField, CheckField, ChoiceField, PatternFrame, usePatternAnswers, type PatternHooks } from "@/components/teaching-patterns/frame";
import { Button } from "@/components/ui/button";
import { countSentences, MINIMUM } from "@/content/teaching-patterns/done.ts";
import { VERDICTS } from "@/content/teaching-patterns/responses.ts";
import type { PatternProps } from "@/content/teaching-patterns/schema.ts";

export function ProveItRightOrWrong({ claim, background, forPrompt, againstPrompt, onResponse, initial }: PatternProps<"prove-it-right-or-wrong"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Prove it right or wrong" title={claim} instruction={background} practice={!onResponse}>
      <div className="grid gap-5 md:grid-cols-2">
        <AnswerField label={forPrompt ?? "Argue that it is right"} value={answers.for} onChange={(value) => setAnswer("for", value)} rows={4} />
        <AnswerField label={againstPrompt ?? "Argue that it is wrong"} value={answers.against} onChange={(value) => setAnswer("against", value)} rows={4} />
      </div>
      <ChoiceField legend="Which side convinced you?" name="verdict" options={VERDICTS} value={answers.verdict} onChange={(value) => setAnswer("verdict", value)} />
      <AnswerField label="What convinced you?" value={answers.reason} onChange={(value) => setAnswer("reason", value)} />
    </PatternFrame>
  );
}

export function CompareAndContrast({ itemA, itemB, aspects, instruction, onResponse, initial }: PatternProps<"compare-and-contrast"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Compare and contrast" title={`${itemA} and ${itemB}`} instruction={instruction ?? "For each row, describe both. Then say how they are alike and how they differ."} practice={!onResponse}>
      {aspects.map((aspect, index) => (
        <fieldset key={aspect} className="space-y-3 border-t border-border pt-4">
          <legend className="float-left mb-3 w-full text-lg font-semibold text-foreground">{aspect}</legend>
          <div className="clear-both grid gap-4 md:grid-cols-2">
            <AnswerField label={itemA} value={answers[`aspect-${index + 1}-a`]} onChange={(value) => setAnswer(`aspect-${index + 1}-a`, value)} />
            <AnswerField label={itemB} value={answers[`aspect-${index + 1}-b`]} onChange={(value) => setAnswer(`aspect-${index + 1}-b`, value)} />
          </div>
        </fieldset>
      ))}
      <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
        <AnswerField label="How are they alike?" value={answers.alike} onChange={(value) => setAnswer("alike", value)} />
        <AnswerField label="How are they different?" value={answers.different} onChange={(value) => setAnswer("different", value)} />
      </div>
    </PatternFrame>
  );
}

export function WhatIsFalse({ misconception, truth, evidence, examples, learnerPrompt, onResponse, initial }: PatternProps<"what-is-false"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  // An example was only possible after reading what is true.
  const revealed = Boolean(answers._opened || answers.example);
  const guessed = Boolean(answers.first?.trim());
  return (
    <PatternFrame name="What is false" title={`“${misconception}”`} instruction="Many people think this. It is false." practice={!onResponse}>
      <AnswerField label="What do you think is wrong with it?" value={answers.first} onChange={(value) => setAnswer("first", value)} />
      {revealed ? (
        <div className="space-y-4">
          <div>
            <p className="font-semibold text-foreground">What is true</p>
            <p className="max-w-[66ch]">{truth}</p>
          </div>
          <div>
            <p className="font-semibold text-foreground">How we know</p>
            <ul className="list-disc space-y-1.5 pl-6">{evidence.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div>
            <p className="font-semibold text-foreground">Examples</p>
            <ul className="list-disc space-y-1.5 pl-6">{examples.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <AnswerField label={learnerPrompt ?? "Now give your own example."} value={answers.example} onChange={(value) => setAnswer("example", value)} />
          <AnswerField label="Another example" value={answers["example-2"]} onChange={(value) => setAnswer("example-2", value)} />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" disabled={!guessed} onClick={() => setAnswer("_opened", "yes")}>Show what is true</Button>
          {guessed ? null : <p className="text-sm text-muted-foreground">Say what you think first.</p>}
        </div>
      )}
    </PatternFrame>
  );
}

export function AWalkThrough({ topic, steps, explainPrompt, onResponse, initial }: PatternProps<"a-walk-through"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  const deeper = Boolean(answers._opened);
  const explained = countSentences(answers.explanation) >= MINIMUM.walkThrough;
  return (
    <PatternFrame name="A walk through" title={topic} instruction="Start with the main steps." practice={!onResponse}>
      <ol className="list-decimal space-y-4 pl-6">
        {steps.map((step, index) => (
          <li key={index}>
            <p className="font-semibold text-foreground">{step.title}</p>
            <p>{step.overview}</p>
            {deeper ? <p className="mt-2 border-l-4 border-primary/50 pl-4">{step.detail}</p> : null}
          </li>
        ))}
      </ol>
      <AnswerField label={explainPrompt ?? "Explain the main steps in your own words."} value={answers.explanation} onChange={(value) => setAnswer("explanation", value)} rows={4} />
      {deeper ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" disabled={!explained} onClick={() => setAnswer("_opened", "yes")}>Go deeper</Button>
          {explained ? null : <p className="text-sm text-muted-foreground">Write your explanation first, in at least two sentences.</p>}
        </div>
      )}
    </PatternFrame>
  );
}

export function ExplainItToSomeone({ topic, audience, mustCover, avoidWords, onResponse, initial }: PatternProps<"explain-it-to-someone"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  const written = (answers.explanation ?? "").toLowerCase();
  const used = avoidWords.filter((word) => written.includes(word.toLowerCase()));
  return (
    <PatternFrame name="Explain it to someone" title={topic} instruction={`Explain it to: ${audience}`} practice={!onResponse}>
      {avoidWords.length > 0 ? <p>Try not to use: <strong>{avoidWords.join(", ")}</strong></p> : null}
      <AnswerField label="Your explanation" value={answers.explanation} onChange={(value) => setAnswer("explanation", value)} rows={5} />
      <p role="status" className="text-sm text-muted-foreground">{used.length > 0 ? `You used: ${used.join(", ")}. Can you say it another way?` : ""}</p>
      <fieldset>
        <legend className="mb-1 font-semibold text-foreground">Did you explain each of these?</legend>
        {mustCover.map((item, index) => (
          <CheckField key={item} label={item} checked={answers[`covered-${index + 1}`] === "yes"} onChange={(checked) => setAnswer(`covered-${index + 1}`, checked ? "yes" : "")} />
        ))}
      </fieldset>
    </PatternFrame>
  );
}

export function MakeAProblem({ topic, requirements, example, onResponse, initial }: PatternProps<"make-a-problem"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Make a problem" title={`Write your own problem: ${topic}`} practice={!onResponse}>
      <div>
        <p className="font-semibold text-foreground">Your problem must</p>
        <ul className="list-disc space-y-1.5 pl-6">{requirements.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      {example ? <p className="border-l-4 border-primary/50 pl-4"><span className="font-semibold">For example: </span>{example}</p> : null}
      <AnswerField label="Your problem" value={answers.problem} onChange={(value) => setAnswer("problem", value)} rows={3} />
      <AnswerField label="Your solution, with every step" value={answers.solution} onChange={(value) => setAnswer("solution", value)} rows={4} />
    </PatternFrame>
  );
}

export function GoodJudgement({ scenarios, outcomePrompt, onResponse, initial }: PatternProps<"good-judgement"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Good judgement" title="What would you do?" instruction="Read both situations. Choose the best action in each, then predict what happens." practice={!onResponse}>
      {scenarios.map((scenario, index) => {
        const key = `scenario-${index + 1}`;
        return (
          <div key={key} className="space-y-4 border-t border-border pt-4">
            <div>
              <p className="text-lg font-semibold text-foreground">{scenario.title}</p>
              <p className="max-w-[66ch]">{scenario.description}</p>
            </div>
            <ChoiceField legend="The best action" name={key} options={scenario.actions} value={answers[`${key}-action`]} onChange={(value) => setAnswer(`${key}-action`, value)} />
            <AnswerField label={outcomePrompt ?? "Why? What do you think would happen next?"} value={answers[`${key}-outcome`]} onChange={(value) => setAnswer(`${key}-outcome`, value)} />
          </div>
        );
      })}
    </PatternFrame>
  );
}
