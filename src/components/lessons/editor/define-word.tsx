"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { lookUpWordAction } from "@/app/study/lesson-editor-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { OPEN_WORDNET } from "@/lib/dictionary/credit";
import { sameText } from "@/lib/glossary/logic";
import { chosenWord, knownWord, lessonMeanings, type FoundMeaning, type KnownWord, type StudiedWord, type Word } from "@/lib/lessons/words";

/** "before" is "Learn the words first" in this section. "tooltip" is for a word that is only mentioned. */
export type DefinePlace = "before" | "tooltip";

const OWN = -1;
const GLOSSARY = "Course glossary";
const LESSON = "Our own, already in this lesson";

/**
 * Chooses or writes the meaning of a word: from the course glossary, from the
 * open dictionary, or in the writer's own words. Nothing is ticked beforehand,
 * because the open dictionary also has meanings that do not suit a student.
 * A word that the lesson already defines starts with what the lesson says.
 */
export function DefineWordForm({ start, inLesson, glossary, places, onDone, onCancel }: { start: string; inLesson: Word[]; glossary: KnownWord[]; places: boolean; onDone: (word: StudiedWord, place: DefinePlace) => void; onCancel: () => void }) {
  const id = useId();
  const [term, setTerm] = useState(start);
  const [found, setFound] = useState<FoundMeaning[]>([]);
  const [state, setState] = useState<{ kind: "idle" | "searching" | "done" } | { kind: "error"; message: string }>({ kind: start ? "searching" : "idle" });
  const [applies, setApplies] = useState(OWN);
  const [definition, setDefinition] = useState("");
  const [also, setAlso] = useState<number[]>([]);
  const [origin, setOrigin] = useState<string>();
  const [knownHere, setKnownHere] = useState(false);
  const [place, setPlace] = useState<DefinePlace>("before");

  const search = useCallback(async (raw: string) => {
    const word = raw.trim();
    if (!word) return;
    setState({ kind: "searching" });
    const result = await lookUpWordAction(word).catch(() => ({ ok: false, message: "The open dictionary can’t be reached. You can still write a meaning yourself." }) as const);
    const forms = result.ok ? [word, result.word] : [word];
    const known = forms.map((form) => knownWord(form, glossary)).find(Boolean);
    const own = lessonMeanings(forms, inLesson);
    const ours = own?.meanings ?? [];
    setFound([...ours.map((meaning) => ({ ...meaning, source: LESSON })), ...(known?.meanings ?? []).filter((meaning) => !ours.some((other) => sameText(other.definition, meaning.definition))).map((meaning) => ({ ...meaning, source: GLOSSARY })), ...(result.ok ? result.meanings.map((meaning) => ({ ...meaning, source: `${OPEN_WORDNET.name}, ${meaning.source}` })) : [])]);
    if (own) setTerm(own.term);
    setApplies(own ? 0 : OWN);
    setDefinition(ours[0]?.definition ?? "");
    setAlso(ours.slice(1).map((_, index) => index + 1));
    setOrigin(known?.origin);
    setKnownHere(Boolean(own));
    setState(result.ok ? { kind: "done" } : { kind: "error", message: result.message });
  }, [glossary, inLesson]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the word that was selected is looked up once, when this opens
    if (start) void search(start);
  }, [start, search]);

  const pick = (index: number) => {
    setApplies(index);
    setAlso(also.filter((other) => other !== index));
    setDefinition(index === OWN ? "" : found[index].definition);
  };
  const ready = term.trim() !== "" && term.trim().length <= 80 && definition.trim() !== "";
  const finish = () => onDone(chosenWord(term, { ...(applies === OWN ? { examples: [] } : found[applies]), definition, origin }, place === "before" ? also.map((index) => found[index]) : [], () => crypto.randomUUID()), place);

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-word`} className="block font-semibold">Word or short phrase</label>
        <div className="flex gap-2">
          <Input id={`${id}-word`} maxLength={80} value={term} onChange={(event) => setTerm(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void search(term); } }} />
          <Button variant="outline" disabled={state.kind === "searching" || !term.trim()} onClick={() => void search(term)}>{state.kind === "searching" ? "Looking…" : "Look up"}</Button>
        </div>
      </div>

      {places ? (
        <fieldset className="space-y-1">
          <legend className="font-semibold">Where should students meet it?</legend>
          {([["before", "Before this section, in “Learn the words first”", "For a word this section studies."], ["tooltip", "Only as a tooltip in the text", "For a word that is only mentioned. It can still be studied in a later section."]] as const).map(([value, label, help]) => (
            <label key={value} className="flex min-h-11 items-start gap-3 py-2">
              <input type="radio" name={`${id}-place`} className="mt-0.5 size-5 shrink-0 accent-primary" checked={place === value} onChange={() => setPlace(value)} />
              <span><span className="font-medium">{label}</span><span className="block text-sm text-muted-foreground">{help}</span></span>
            </label>
          ))}
        </fieldset>
      ) : null}

      <fieldset className="space-y-3">
        <legend className="font-semibold">Which meaning applies here?</legend>
        <p role="status" className="text-muted-foreground">
          {state.kind === "searching" ? "Looking for meanings…" : state.kind === "error" ? state.message : state.kind === "done" && found.length === 0 ? "No meanings found. Write one below." : place === "before" && found.length > 0 ? "Also tick any other meanings that students should see." : ""}
        </p>
        <ul className="divide-y divide-border">
          {found.map((meaning, index) => (
            <li key={index} className="space-y-1 py-3">
              <label className="flex items-start gap-3">
                <input type="radio" name={`${id}-applies`} className="mt-0.5 size-5 shrink-0 accent-primary" checked={applies === index} onChange={() => pick(index)} />
                <span>
                  <span id={`${id}-meaning-${index}`}>{meaning.definition}</span>
                  {meaning.examples.length > 0 ? <span className="block text-sm italic">“{meaning.examples[0]}”</span> : null}
                  <span className="block text-sm text-muted-foreground">{[meaning.source, meaning.note ? "with a note" : "", meaning.image ? "with a picture" : ""].filter(Boolean).join(", ")}</span>
                </span>
              </label>
              {place === "before" && applies !== index ? (
                <label className="ml-8 inline-flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="size-5 accent-primary" aria-describedby={`${id}-meaning-${index}`} checked={also.includes(index)} disabled={!also.includes(index) && also.length >= 8} onChange={(event) => setAlso(event.target.checked ? [...also, index].sort((a, b) => a - b) : also.filter((other) => other !== index))} />
                  Show as another meaning
                </label>
              ) : null}
            </li>
          ))}
          <li className="py-3">
            <label className="flex min-h-11 items-center gap-3">
              <input type="radio" name={`${id}-applies`} className="size-5 shrink-0 accent-primary" checked={applies === OWN} onChange={() => pick(OWN)} />
              <span>I’ll write it myself</span>
            </label>
          </li>
        </ul>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-definition`} className="block font-semibold">The meaning, as students read it</label>
          <Textarea id={`${id}-definition`} rows={3} maxLength={1000} value={definition} onChange={(event) => setDefinition(event.target.value)} />
        </div>
      </fieldset>

      <div className="flex flex-wrap gap-3">
        <Button disabled={!ready} onClick={finish}>{knownHere ? "Use this" : "Add this word"}</Button>
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
      <p className="text-sm text-muted-foreground">
        <a href={OPEN_WORDNET.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{OPEN_WORDNET.name}</a>, based on Princeton WordNet, {OPEN_WORDNET.licence}. Check a science meaning before you use it: the open dictionary is not always right.
      </p>
    </div>
  );
}

export function DefineWordSheet({ start, inLesson, glossary, onDone, onCancel }: { start: string; inLesson: Word[]; glossary: KnownWord[]; onDone: (word: StudiedWord, place: DefinePlace) => void; onCancel: () => void }) {
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
        <SheetHeader className="border-b border-border pr-16">
          <SheetTitle className="text-2xl">Define this word</SheetTitle>
          <SheetDescription>Choose a meaning, or write your own.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          <DefineWordForm start={start} inLesson={inLesson} glossary={glossary} places onDone={onDone} onCancel={onCancel} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
