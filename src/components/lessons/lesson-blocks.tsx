"use client";

/** The lesson blocks that are not Teaching Patterns: videos, articles, real-world exercises and questions. */
import { useId } from "react";
import { YouTubeEmbed } from "@/components/content/youtube-embed";
import { AnswerField, usePatternAnswers, type PatternHooks } from "@/components/teaching-patterns/frame";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { LessonBlock } from "@/lib/lessons/format";

type BlockProps<T extends LessonBlock["type"]> = Extract<LessonBlock, { type: T }>;

const card = "space-y-5 rounded-2xl border border-border bg-card p-5 shadow-2xs sm:p-6";
const practiceNote = <p className="text-sm text-muted-foreground">This is a practice space. What you enter here is not saved.</p>;

export function LessonVideo({ url, title, creator, lookFor }: BlockProps<"video">) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={card}>
      <header className="space-y-2.5">
        <Badge variant="info">Video</Badge>
        <h4 id={id} className="font-heading text-xl font-semibold text-foreground">{title}</h4>
        <p className="text-sm text-muted-foreground">{creator}, YouTube</p>
      </header>
      <YouTubeEmbed url={url} title={`${creator}: ${title}`} />
      <div className="space-y-2">
        <p className="font-semibold text-foreground">What to look for</p>
        <ul className="list-disc space-y-1.5 pl-6">{lookFor.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </div>
    </section>
  );
}

export function LessonArticle({ url, title, creator, purpose, lookFor }: BlockProps<"article">) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={card}>
      <header className="space-y-2.5">
        <Badge variant="info">Reading</Badge>
        <h4 id={id} className="font-heading text-xl font-semibold text-foreground">
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">{title}<span className="sr-only"> (opens in a new tab)</span></a>
        </h4>
        <p className="text-sm text-muted-foreground">{creator}</p>
      </header>
      <p className="max-w-[66ch]">{purpose}</p>
      {lookFor.length > 0 ? <ul className="list-disc space-y-1.5 pl-6">{lookFor.map((item, index) => <li key={index}>{item}</li>)}</ul> : null}
    </section>
  );
}

export function RealWorldExercise({ title, purpose, minutes, materials, safety, supervision, storageAndDisposal, steps, reportPrompt, onResponse }: BlockProps<"real-world-exercise"> & PatternHooks) {
  const id = useId();
  const { answers, setAnswer } = usePatternAnswers(onResponse);
  return (
    <section aria-labelledby={id} className={card}>
      <header className="space-y-2.5">
        <Badge variant="info">Real-world exercise</Badge>
        <h4 id={id} className="font-heading text-xl font-semibold text-foreground">{title}</h4>
        <p className="max-w-[66ch]">{purpose}</p>
        {minutes ? <p className="text-sm text-muted-foreground">About {minutes} minutes</p> : null}
      </header>
      <div className="space-y-2">
        <p className="font-semibold text-foreground">You need</p>
        <ul className="list-disc space-y-1.5 pl-6">{materials.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </div>
      <Alert tone="warning" title="Stay safe">
        <ul className="list-disc pl-6">{safety.map((item, index) => <li key={index}>{item}</li>)}</ul>
        <p className="mt-2"><strong>Supervision:</strong> {supervision}</p>
      </Alert>
      <ol className="list-decimal space-y-2 pl-6">{steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
      <p className="max-w-[66ch]"><strong>Storing and clearing up:</strong> {storageAndDisposal}</p>
      <AnswerField label={reportPrompt} value={answers.report} onChange={(value) => setAnswer("report", value)} rows={4} />
      {onResponse ? null : practiceNote}
    </section>
  );
}

export function LessonQuestion({ prompt, parts, onResponse }: BlockProps<"question"> & PatternHooks) {
  const id = useId();
  const { answers, setAnswer } = usePatternAnswers(onResponse);
  return (
    <section aria-labelledby={id} className={card}>
      <Badge variant="info">Question</Badge>
      <p id={id} className="max-w-[66ch] text-lg whitespace-pre-line text-foreground">{prompt}</p>
      {parts.length === 0
        ? <AnswerField label="Your answer" value={answers.answer} onChange={(value) => setAnswer("answer", value)} rows={4} />
        : parts.map((part) => <AnswerField key={part.id} label={part.prompt} value={answers[part.id]} onChange={(value) => setAnswer(part.id, value)} rows={3} />)}
      {onResponse ? null : practiceNote}
    </section>
  );
}
