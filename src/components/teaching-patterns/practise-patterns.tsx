"use client";

/** Patterns for copying, rehearsing, observing and learning words. */
import { Check, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { AnswerField, CreditedImage, PatternFrame, usePatternAnswers, type PatternHooks } from "@/components/teaching-patterns/frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sameLine } from "@/content/teaching-patterns/logic.ts";
import type { PatternProps } from "@/content/teaching-patterns/schema.ts";

const REPEAT_DEFAULT = { say: "Say each line aloud, exactly as it is written.", write: "Type each line exactly as it is written.", do: "Copy each action exactly." };

export function RepeatAfterMe({ instruction, mode, lines, onResponse, initial }: PatternProps<"repeat-after-me"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Repeat after me" title={instruction ?? REPEAT_DEFAULT[mode]} practice={!onResponse}>
      <ol className="space-y-5">
        {lines.map((line, index) => {
          const key = `line-${index + 1}`;
          const typed = answers[key] ?? "";
          const done = mode === "write" ? sameLine(typed, line.text) : typed === "done";
          return (
            <li key={key} className="space-y-2.5">
              <p className="border-l-4 border-primary/50 pl-4 text-lg text-foreground">{line.text}</p>
              {line.note ? <p className="text-sm text-muted-foreground">{line.note}</p> : null}
              {mode === "write" ? (
                <>
                  <Input aria-label={`Type line ${index + 1}`} autoComplete="off" value={typed} onChange={(event) => setAnswer(key, event.target.value)} />
                  <p role="status" className="min-h-6 text-sm text-muted-foreground">{done ? "Exactly right." : typed.trim() ? "Not the same yet. Compare it word by word." : ""}</p>
                </>
              ) : (
                <Button variant={done ? "secondary" : "outline"} aria-pressed={done} onClick={() => setAnswer(key, done ? "" : "done")}>
                  {done ? <Check aria-hidden /> : null}
                  {mode === "say" ? "I said it" : "I did it"}
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </PatternFrame>
  );
}

export function LookAtItClosely({ object, instruction, image, properties, onResponse, initial }: PatternProps<"look-at-it-closely"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Look at it closely" title={object} instruction={instruction ?? "Look carefully, then record what you notice."} practice={!onResponse}>
      {image ? (
        <CreditedImage image={image} />
      ) : null}
      {properties.map((property) => (
        <AnswerField key={property.id} label={property.label} help={property.prompt} value={answers[property.id]} onChange={(value) => setAnswer(property.id, value)} />
      ))}
    </PatternFrame>
  );
}

export function TalkingHeads({ scenario, learnerRole, turns, onResponse, initial }: PatternProps<"talking-heads"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState<number[]>([]);
  const rehearsals = Number(answers.rehearsals ?? 0);
  return (
    <PatternFrame name="Talking heads" title={scenario} instruction={`You are ${learnerRole}. Read your lines aloud, then hide them and try again.`} practice={!onResponse}>
      <ol className="space-y-3">
        {turns.map((turn, index) => {
          const mine = turn.speaker === learnerRole;
          const covered = mine && hidden && !shown.includes(index);
          return (
            <li key={index} className={mine ? "ml-6 rounded-xl bg-primary-soft p-4 sm:ml-16" : "mr-6 rounded-xl bg-muted p-4 sm:mr-16"}>
              <p className="text-sm font-semibold text-muted-foreground">{turn.speaker}</p>
              {covered ? <Button variant="link" className="px-0" onClick={() => setShown([...shown, index])}>Show my line</Button> : <p className="text-foreground">{turn.line}</p>}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => { setHidden(!hidden); setShown([]); }}>
          {hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
          {hidden ? "Show my lines" : "Hide my lines"}
        </Button>
        <Button variant="outline" onClick={() => { setAnswer("rehearsals", String(rehearsals + 1)); setShown([]); }}>I finished a run</Button>
        <p role="status" className="text-sm text-muted-foreground">{rehearsals > 0 ? `${rehearsals} ${rehearsals === 1 ? "run" : "runs"} done` : ""}</p>
      </div>
    </PatternFrame>
  );
}

export function LearnTheWordsFirst({ terms, instruction, onResponse, initial }: PatternProps<"learn-the-words-first"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  return (
    <PatternFrame name="Learn the words first" title="Words for this lesson" instruction={instruction ?? "Read each meaning, then use the word in a sentence of your own."} practice={!onResponse}>
      <dl className="space-y-6">
        {terms.map((term) => (
          <div key={term.id} className="space-y-2">
            <dt className="text-lg font-semibold text-foreground">{term.term}</dt>
            <dd className="space-y-3">
              <p className="max-w-[66ch]">{term.definition}</p>
              <AnswerField label={`Your sentence with “${term.term}”`} value={answers[term.id]} onChange={(value) => setAnswer(term.id, value)} />
            </dd>
          </div>
        ))}
      </dl>
    </PatternFrame>
  );
}

export function PerformAndReport({ skill, steps, checklist, safety, reportPrompt, onResponse, initial }: PatternProps<"perform-and-report"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  const marked = checklist.filter((item) => answers[item.id]).length;
  return (
    <PatternFrame name="Perform and report" title={skill} instruction="Show this skill to a friend. They mark what they saw." practice={!onResponse}>
      <div className="rounded-xl border border-warning-border bg-warning-surface p-4 text-warning-foreground">
        <p className="font-semibold">Stay safe</p>
        <ul className="list-disc pl-6">{safety.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      {steps.length > 0 ? <ol className="list-decimal space-y-1.5 pl-6">{steps.map((step) => <li key={step}>{step}</li>)}</ol> : null}
      <div className="divide-y divide-border">
        {checklist.map((item) => (
          <div key={item.id} role="group" aria-label={item.criterion} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="min-w-0 flex-1 basis-56">{item.criterion}</p>
            <div className="flex gap-2">
              {[["yes", "Yes"], ["not-yet", "Not yet"]].map(([value, label]) => (
                <Button key={value} size="sm" variant={answers[item.id] === value ? "default" : "outline"} aria-pressed={answers[item.id] === value} onClick={() => setAnswer(item.id, value)}>{label}</Button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p role="status" className="text-sm text-muted-foreground">{marked} of {checklist.length} marked</p>
      <AnswerField label={reportPrompt ?? "What went well, and what will you practise?"} value={answers.report} onChange={(value) => setAnswer("report", value)} />
    </PatternFrame>
  );
}
