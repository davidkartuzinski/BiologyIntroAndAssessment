"use client";

import { Check, ExternalLink, X } from "lucide-react";
import { useId, useState } from "react";
import { PEN_BOX } from "@/components/ruled";
import { CreditedImage, PatternFrame, type PatternHooks } from "@/components/teaching-patterns/frame";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { PatternProps } from "@/content/teaching-patterns/schema.ts";
import { wordAnchor } from "@/lib/glossary/logic";
import { useSentences } from "@/hooks/use-sentences";
import { sentenceProblem, sentencesLeft } from "@/lib/lessons/sentences.ts";
import { site } from "@/site/site";

type Term = PatternProps<"learn-the-words-first">["terms"][number];

const linkStyle = "inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary underline underline-offset-4";

function Examples({ items = [] }: { items?: string[] }) {
  if (items.length === 0) return null;
  return <ul className="max-w-[66ch] space-y-1 font-serif italic">{items.map((item) => <li key={item}>“{item}”</li>)}</ul>;
}

/** The sentences written so far, and one box below them. Enter moves a sentence from the box into the list. */
function Sentences({ word, sentences, onAdd, onRemove }: { word: string; sentences: string[]; onAdd: (text: string) => void; onRemove: (index: number) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const add = () => {
    const found = text.trim() ? sentenceProblem(sentences, text) : "";
    setProblem(found);
    if (found || !text.trim()) return;
    onAdd(text);
    setText("");
  };
  return (
    <div className="space-y-3">
      <ul aria-label={`Your sentences with “${word}”`} aria-live="polite" className={sentences.length > 0 ? "divide-y divide-border" : "sr-only"}>
        {sentences.map((sentence, index) => (
          <li key={sentence} className="flex items-start gap-3 py-1">
            <span className="min-w-0 flex-1 py-2 font-serif text-lg break-words text-primary">{sentence}</span>
            <Button variant="ghost" size="icon" aria-label={`Remove: ${sentence}`} onClick={() => onRemove(index)}><X aria-hidden /></Button>
          </li>
        ))}
      </ul>
      <div className="space-y-2">
        <label htmlFor={id} className="block font-semibold text-foreground">Your own sentence with “{word}”</label>
        <Textarea
          id={id}
          rows={1}
          maxLength={500}
          enterKeyHint="done"
          className={`${PEN_BOX} min-h-18`}
          aria-describedby={`${id}-help`}
          value={text}
          onChange={(event) => { setText(event.target.value); setProblem(""); }}
          onKeyDown={(event) => {
            // Enter also ends a word that is being composed, as in Japanese.
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            add();
          }}
        />
        <p id={`${id}-help`} role="status" className={problem ? "text-sm font-semibold text-foreground" : "text-sm text-muted-foreground"}>{problem || "Press Enter to add it."}</p>
      </div>
    </div>
  );
}

function OtherMeaning({ word, meaning, sentences, done, onAdd, onRemove }: { word: string; meaning: NonNullable<Term["otherMeanings"]>[number]; sentences: string[]; done: boolean; onAdd: (text: string) => void; onRemove: (index: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="space-y-2">
      <p className="max-w-[66ch]">{meaning.definition}</p>
      <Examples items={meaning.examples} />
      {done ? null : open || sentences.length > 0
        ? <Sentences word={word} sentences={sentences} onAdd={onAdd} onRemove={onRemove} />
        : <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Write a sentence with this meaning</Button>}
    </li>
  );
}

/**
 * The words a section studies. The meaning that applies there comes first and
 * says so. Sentences are only for the student, who marks the words done after
 * writing at least two for each.
 */
export function LearnTheWordsFirst({ terms, instruction, sentencesKey }: PatternProps<"learn-the-words-first"> & PatternHooks) {
  const { written, done = false, add, remove, finish, again } = useSentences(sentencesKey);
  const sentencesFor = (id: string) => (Object.hasOwn(written, id) ? written[id] : []);
  const unfinished = terms.map(({ id, term }) => ({ id, term, left: sentencesLeft(sentencesFor(id)) })).filter(({ left }) => left > 0);
  return (
    <PatternFrame name="Learn the words first" title="Words for this section" instruction={instruction ?? "Read each meaning. Then use the word in sentences of your own."} practice={!sentencesKey}>
      <p className="max-w-[66ch] font-semibold text-foreground">Write at least two different sentences for each word. Write more if you like, until you are sure of it.</p>
      <dl className="space-y-9">
        {terms.map(({ id, term, definition, examples, note, image, explainedBelow, otherMeanings = [] }) => (
          <div key={id} className="space-y-3">
            <dt className="font-heading text-xl font-semibold text-foreground">{term}</dt>
            <dd className="space-y-3">
              {otherMeanings.length > 0 ? <Badge variant="info">In this section</Badge> : null}
              <p className="max-w-[66ch] text-foreground">{definition}</p>
              <Examples items={examples} />
              {note ? <p className="max-w-[66ch] whitespace-pre-line text-muted-foreground">{note}</p> : null}
              {image ? <div className="max-w-md"><CreditedImage image={image} /></div> : null}
              {explainedBelow ? <p className="max-w-[66ch] text-muted-foreground">The section below explains this more fully.</p> : null}
              {done ? null : <Sentences word={term} sentences={sentencesFor(id)} onAdd={(text) => add(id, text)} onRemove={(index) => remove(id, index)} />}
            </dd>
            {otherMeanings.length > 0 ? (
              <dd className="space-y-3 border-l-2 border-border pl-4">
                <p className="font-semibold">“{term}” can also mean something else</p>
                <ol className="list-decimal space-y-4 pl-5">
                  {otherMeanings.map((meaning) => <OtherMeaning key={meaning.id} word={term} meaning={meaning} done={done} sentences={sentencesFor(`${id}/${meaning.id}`)} onAdd={(text) => add(`${id}/${meaning.id}`, text)} onRemove={(index) => remove(`${id}/${meaning.id}`, index)} />)}
                </ol>
              </dd>
            ) : null}
            <dd className="flex flex-wrap gap-x-6 text-sm">
              <a className={linkStyle} href={`${site.dictionary.url}${encodeURIComponent(term.toLowerCase())}`} target="_blank" rel="noopener noreferrer">
                Study “{term}” in {site.dictionary.name}<ExternalLink aria-hidden className="size-4" /><span className="sr-only"> (opens in a new tab)</span>
              </a>
              <a className={linkStyle} href={`/study/glossary#${wordAnchor(term)}`} target="_blank" rel="noopener noreferrer">
                Glossary<ExternalLink aria-hidden className="size-4" /><span className="sr-only">: {term} (opens in a new tab)</span>
              </a>
            </dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2" role="status">
        {done ? (
          <div className="flex flex-wrap items-center gap-4">
            <p className="flex items-center gap-2 font-semibold text-foreground"><Check aria-hidden className="size-5 text-primary" />You marked these words done.</p>
            <Button variant="outline" size="sm" onClick={again}>Write more sentences</Button>
          </div>
        ) : (
          <>
            <Button disabled={unfinished.length > 0} onClick={finish}>I know these words</Button>
            {unfinished.length > 0 ? (
              <div className="text-sm text-muted-foreground">
                <p>Still to write:</p>
                <ul className="list-disc pl-5">{unfinished.map(({ id, term, left }) => <li key={id}>{term}: {left === 1 ? "1 more sentence" : `${left} sentences`}</li>)}</ul>
              </div>
            ) : sentencesKey ? <p className="text-sm text-muted-foreground">Press it when you are satisfied. It erases your sentences, which nobody else can see.</p> : null}
          </>
        )}
      </div>
    </PatternFrame>
  );
}
