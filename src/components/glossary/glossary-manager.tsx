"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { restoreGlossaryDefaultAction, setGlossaryActiveAction, type GlossaryResult } from "@/app/study/glossary-actions";
import { MeaningDetails, WordOrigin } from "@/components/glossary/meaning-details";
import { WordForm } from "@/components/glossary/word-form";
import { StatusToast } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ATTENTION, filterEntries, meaningsOf, needsAttention, type Attention, type GlossaryEntry } from "@/lib/glossary/logic";
import { subjectName } from "@/lib/subjects/rules.ts";
import { subjects } from "@/site/site";

type Entry = GlossaryEntry & { updatedByName: string | null };

const NEW = "";
const rowId = (id: string) => `edit-${id}`;

/** taught is null, and filters is false, until script 0022 is run. start is the word to open at once. */
export function GlossaryManager({ entries, editable, taught, filters, start }: { entries: Entry[]; editable: boolean; taught: Record<string, string[]> | null; filters: boolean; start?: string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Attention | null>(null);
  // The word that is being edited: NEW for a new one, null when none is.
  const [open, setOpen] = useState<string | null>(editable && entries.some((entry) => entry.id === start) ? (start ?? null) : null);
  const [dirty, setDirty] = useState(false);
  const [result, setResult] = useState<GlossaryResult | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Warn before leaving with unsaved edits, also through a link on this site.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    const follow = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.getAttribute("href")?.startsWith("#") || link.getAttribute("target") === "_blank" || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (window.confirm("You have unsaved changes. Leave without saving them?")) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", follow, true);
    };
  }, [dirty]);

  useEffect(() => {
    if (start) document.getElementById(rowId(start))?.scrollIntoView();
  }, [start]);

  const attention = useMemo(() => new Map(entries.map((entry) => [entry.id, needsAttention(entry, taught)])), [entries, taught]);
  // The word that is open stays, even when saving it takes it off the list.
  const shown = useMemo(() => {
    const found = new Set(filterEntries(entries, query).filter((entry) => !filter || attention.get(entry.id)?.includes(filter)).map((entry) => entry.id));
    return entries.filter((entry) => found.has(entry.id) || entry.id === open);
  }, [entries, query, filter, attention, open]);

  function show(next: string | null) {
    if (dirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    const closed = open;
    setDirty(false);
    setOpen(next);
    setResult(null);
    // The keyboard goes back to where the editing began.
    if (next === null && closed !== null) requestAnimationFrame(() => document.getElementById(closed === NEW ? "glossary-add" : `${rowId(closed)}-button`)?.focus());
  }
  const added = useCallback((id: string) => {
    setDirty(false);
    setOpen(id);
    setResult({ ok: true, message: "Added to the glossary." });
  }, []);
  const lists = (Object.keys(ATTENTION) as Attention[]).filter((name) => name !== "lesson" || taught);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <label htmlFor="glossary-search" className="block text-sm font-semibold text-foreground">Search</label>
          <Input
            id="glossary-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Word, alternative form, or definition"
          />
        </div>
        {editable ? <Button id="glossary-add" type="button" onClick={() => show(NEW)}>Add a word or phrase</Button> : null}
      </div>

      {filters ? (
        <div role="group" aria-label="Show words that need attention" className="flex flex-wrap gap-2">
          {[null, ...lists].map((name) => (
            <Button key={name ?? "all"} type="button" size="sm" variant={filter === name ? "secondary" : "outline"} aria-pressed={filter === name} onClick={() => setFilter(name)}>
              {name ? ATTENTION[name] : "All words"} ({name ? entries.filter((entry) => attention.get(entry.id)?.includes(name)).length : entries.length})
            </Button>
          ))}
        </div>
      ) : null}

      {open === NEW ? <div className="rounded-2xl border-2 border-primary/40 bg-card p-6 shadow-2xs"><WordForm onDirty={setDirty} onAdded={added} onClose={() => show(null)} /></div> : null}
      {result ? <StatusToast tone={result.ok ? "success" : "error"} role={result.ok ? "status" : "alert"}>{result.message}</StatusToast> : null}

      <p className="text-sm text-muted-foreground">{shown.length} of {entries.length} entries</p>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-2xs">
        {shown.map((entry) => {
          const changed = entry.isDefault && (entry.term !== entry.defaultTerm || entry.definition !== entry.defaultDefinition || entry.aliases.join("|") !== (entry.defaultAliases ?? []).join("|"));
          return (
            <li key={entry.id} id={rowId(entry.id)} className={open === entry.id ? "scroll-mt-20 border-l-4 border-l-primary px-5 py-6" : "scroll-mt-20 space-y-3 px-5 py-4"}>
              {open === entry.id ? <WordForm key={entry.id} entry={entry} onDirty={setDirty} onAdded={added} onClose={() => show(null)} /> : (
              <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-lg font-semibold text-foreground">{entry.term}</span>
                <Badge variant={changed ? "info" : "secondary"}>{entry.isDefault ? (changed ? "Default, edited" : "Default") : "Added by reviewer"}</Badge>
                {entry.subject === subjects[0].id ? null : <Badge variant="outline">{subjectName(entry.subject)}</Badge>}
                {!entry.active ? <Badge variant="warning">Inactive, hidden from students</Badge> : null}
                {filters && !entry.reviewedAt ? <Badge variant="outline">Not reviewed yet</Badge> : null}
              </div>
              <ol className={entry.otherMeanings.length > 0 ? "list-decimal space-y-2 pl-6" : ""}>
                {meaningsOf(entry).map(({ definition, ...details }, index) => <li key={index} className={entry.otherMeanings.length > 0 ? "space-y-1" : "list-none space-y-1"}><p className="max-w-[66ch]">{definition}</p><MeaningDetails {...details} /></li>)}
              </ol>
              {entry.origin ? <WordOrigin text={entry.origin} /> : null}
              {entry.aliases.length ? <p className="text-sm text-muted-foreground">Alternative forms: {entry.aliases.join(", ")}</p> : null}
              {entry.updatedAt ? (
                <p className="text-sm text-muted-foreground">Last changed by {entry.updatedByName ?? "a reviewer"}, {new Date(entry.updatedAt).toLocaleString()}</p>
              ) : null}
              {changed ? <p className="text-sm text-muted-foreground">Original default: “{entry.defaultDefinition}”</p> : null}
              {editable ? (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button id={`${rowId(entry.id)}-button`} type="button" size="sm" variant="outline" aria-label={`Edit ${entry.term}`} onClick={() => show(entry.id)}>Edit</Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => startTransition(async () => setResult(await setGlossaryActiveAction(entry.id, !entry.active)))}
                  >
                    {entry.active ? "Deactivate" : "Activate"}
                  </Button>
                  {changed ? (
                    confirmRestore === entry.id ? (
                      <>
                        <span className="text-sm">Replace the current wording with the original default?</span>
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending}
                          onClick={() => startTransition(async () => { setResult(await restoreGlossaryDefaultAction(entry.id)); setConfirmRestore(null); })}
                        >
                          Yes, restore default
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setConfirmRestore(null)}>Keep current wording</Button>
                      </>
                    ) : (
                      <Button type="button" size="sm" variant="outline" onClick={() => setConfirmRestore(entry.id)}>Restore default…</Button>
                    )
                  ) : null}
                </div>
              ) : null}
              </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
