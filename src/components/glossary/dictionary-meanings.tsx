"use client";

import { Check, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { lookUpWordAction } from "@/app/study/lesson-editor-actions";
import { Button } from "@/components/ui/button";
import { OPEN_WORDNET } from "@/lib/dictionary/credit";
import { sameText } from "@/lib/glossary/logic";
import type { FoundMeaning } from "@/lib/lessons/words";

const OFFLINE = "The open dictionary can’t be reached. You can still write a meaning yourself.";

/** What the open dictionary says about a word. A meaning that is added can be changed before it is saved. */
export function DictionaryMeanings({ term, start, used, onAdd }: { term: string; /** Looked up at once when this opens. */ start: string; used: string[]; onAdd: (meaning: FoundMeaning) => void }) {
  const [state, setState] = useState<{ word: string; meanings: FoundMeaning[]; message: string } | null>(null);
  const [searching, setSearching] = useState(start !== "");

  const search = useCallback(async (raw: string) => {
    setSearching(true);
    const result = await lookUpWordAction(raw.trim()).catch(() => ({ ok: false, message: OFFLINE }) as const);
    setState(result.ok ? { word: result.word, meanings: result.meanings, message: result.meanings.length > 0 ? "" : `The open dictionary doesn’t have “${raw.trim()}”.` } : { word: raw, meanings: [], message: result.message });
    setSearching(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the word is looked up once, when this opens
    if (start) void search(start);
  }, [start, search]);

  return (
    <section aria-label="Meanings in the open dictionary" className="space-y-3 border-l-2 border-border pl-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">In the open dictionary{state?.meanings.length ? `: “${state.word}”` : ""}</h3>
        <Button type="button" variant="outline" size="sm" disabled={searching || !term.trim()} onClick={() => void search(term)}>{searching ? "Looking…" : term.trim() ? `Look up “${term.trim()}”` : "Look up"}</Button>
      </div>
      <p role="status" className={state?.message ? "text-muted-foreground" : "sr-only"}>{searching ? "Looking for meanings…" : state?.message}</p>
      <ul className="max-h-96 divide-y divide-border overflow-y-auto" tabIndex={state?.meanings.length ? 0 : undefined} aria-label="Meanings found">
        {state?.meanings.map((meaning, index) => {
          const added = used.some((definition) => sameText(definition, meaning.definition));
          return (
            <li key={index} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p>{meaning.definition}</p>
                {meaning.examples.length > 0 ? <p className="text-sm italic">“{meaning.examples[0]}”</p> : null}
                <p className="text-sm text-muted-foreground">{meaning.source}</p>
              </div>
              <Button type="button" variant="outline" size="sm" disabled={added} aria-label={`${added ? "Added" : "Add"}: ${meaning.definition}`} onClick={() => onAdd(meaning)}>{added ? <Check aria-hidden /> : <Plus aria-hidden />}{added ? "Added" : "Add"}</Button>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">
        <a href={OPEN_WORDNET.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{OPEN_WORDNET.name}<span className="sr-only"> (opens in a new tab)</span></a>, based on Princeton WordNet, {OPEN_WORDNET.licence}. Check a science meaning before you use it: the open dictionary is not always right.
      </p>
    </section>
  );
}
