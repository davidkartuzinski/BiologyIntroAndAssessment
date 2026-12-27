"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { restoreGlossaryDefaultAction, saveGlossaryEntryAction, setGlossaryActiveAction, type GlossaryResult } from "@/app/study/glossary-actions";
import { GlossaryTerm } from "@/components/glossary/glossary-term";
import { StatusToast } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { filterEntries, type GlossaryEntry } from "@/lib/glossary/logic";
import { subjectName } from "@/lib/subjects/rules.ts";
import { subjects } from "@/site/site";

type Entry = GlossaryEntry & { updatedByName: string | null };
type Form = { id?: string; subject: string; term: string; definition: string; aliases: string; otherMeanings: string[]; active: boolean };

const empty: Form = { subject: subjects[0].id, term: "", definition: "", aliases: "", otherMeanings: [], active: true };
const toForm = (entry: Entry): Form => ({ id: entry.id, subject: entry.subject, term: entry.term, definition: entry.definition, aliases: entry.aliases.join(", "), otherMeanings: entry.otherMeanings.map((meaning) => meaning.definition), active: entry.active });

export function GlossaryManager({ entries, editable }: { entries: Entry[]; editable: boolean }) {
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [original, setOriginal] = useState<Form | null>(null);
  const [result, setResult] = useState<GlossaryResult | null>(null);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = form !== null && JSON.stringify(form) !== JSON.stringify(original);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const shown = useMemo(() => filterEntries(entries, query), [entries, query]);

  function open(next: Form) {
    if (dirty && !window.confirm("You have unsaved changes. Discard them?")) return;
    setForm(next);
    setOriginal(next);
    setResult(null);
  }

  function save() {
    if (!form) return;
    startTransition(async () => {
      const outcome = await saveGlossaryEntryAction(form);
      setResult(outcome);
      if (outcome.ok) {
        const saved = { ...form, id: outcome.id ?? form.id };
        setForm(saved);
        setOriginal(saved);
      }
    });
  }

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
        {editable ? <Button type="button" onClick={() => open(empty)}>Add a word or phrase</Button> : null}
      </div>

      {form ? (
        <section className="space-y-4 rounded-2xl border-2 border-primary/40 bg-card p-6 shadow-2xs" aria-labelledby="glossary-edit-heading">
          <h2 id="glossary-edit-heading" className="font-heading text-xl font-semibold">{form.id ? `Edit “${original?.term}”` : "Add a word or phrase"}</h2>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <div className="space-y-1.5">
              <label htmlFor="g-term" className="block text-sm font-semibold">Word or phrase</label>
              <Input id="g-term" required value={form.term} onChange={(event) => setForm({ ...form, term: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="g-subject" className="block text-sm font-semibold">Subject</label>
              <select id="g-subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} className="min-h-11 rounded-md border border-input bg-surface-elevated px-3 text-foreground">
                {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
              <p className="text-sm text-muted-foreground">Only students of this subject find the word.</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="g-definition" className="block text-sm font-semibold">Definition, shown when a lesson doesn’t say which meaning applies</label>
              <Textarea id="g-definition" required rows={3} value={form.definition} onChange={(event) => setForm({ ...form, definition: event.target.value })} />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Other meanings (optional)</legend>
              {form.otherMeanings.map((meaning, index) => (
                <div key={index} className="flex items-start gap-2">
                  <Textarea aria-label={`Other meaning ${index + 1}`} rows={2} value={meaning} onChange={(event) => setForm({ ...form, otherMeanings: form.otherMeanings.map((other, position) => (position === index ? event.target.value : other)) })} />
                  <Button type="button" size="sm" variant="outline" aria-label={`Remove other meaning ${index + 1}`} onClick={() => setForm({ ...form, otherMeanings: form.otherMeanings.filter((_, position) => position !== index) })}>Remove</Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" onClick={() => setForm({ ...form, otherMeanings: [...form.otherMeanings, ""] })}>Add a meaning</Button>
            </fieldset>
            <div className="space-y-1.5">
              <label htmlFor="g-aliases" className="block text-sm font-semibold">Alternative forms (optional, separated by commas)</label>
              <Input id="g-aliases" value={form.aliases} onChange={(event) => setForm({ ...form, aliases: event.target.value })} placeholder="for example: cells" />
            </div>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} className="size-5 accent-primary" />
              <span>Active (shown to Lauren)</span>
            </label>
            <div className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">Preview of what Lauren sees</p>
              <p className="mt-1.5">
                …a sentence using{" "}
                {form.term.trim() && form.definition.trim() ? (
                  <GlossaryTerm text={form.term.trim()} term={form.term.trim()} definition={form.definition.trim()} />
                ) : (
                  <em>(enter a word and definition)</em>
                )}{" "}
                in context…
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={pending || !dirty}>{pending ? "Saving…" : "Save"}</Button>
              <Button type="button" variant="outline" onClick={() => { if (!dirty || window.confirm("Discard your changes?")) { setForm(null); setOriginal(null); } }}>
                Cancel
              </Button>
              {dirty ? <span className="text-sm text-muted-foreground">Unsaved changes</span> : null}
            </div>
            {result ? (
              <StatusToast tone={result.ok ? "success" : "error"} role={result.ok ? "status" : "alert"}>
                {result.message}
              </StatusToast>
            ) : null}
          </form>
        </section>
      ) : result ? (
        <StatusToast tone={result.ok ? "success" : "error"} role={result.ok ? "status" : "alert"}>
          {result.message}
        </StatusToast>
      ) : null}

      <p className="text-sm text-muted-foreground">{shown.length} of {entries.length} entries</p>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-2xs">
        {shown.map((entry) => {
          const changed = entry.isDefault && (entry.term !== entry.defaultTerm || entry.definition !== entry.defaultDefinition || entry.aliases.join("|") !== (entry.defaultAliases ?? []).join("|"));
          return (
            <li key={entry.id} className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-heading text-lg font-semibold text-foreground">{entry.term}</span>
                <Badge variant={changed ? "info" : "secondary"}>{entry.isDefault ? (changed ? "Default, edited" : "Default") : "Added by reviewer"}</Badge>
                {entry.subject === subjects[0].id ? null : <Badge variant="outline">{subjectName(entry.subject)}</Badge>}
                {!entry.active ? <Badge variant="warning">Inactive — hidden from Lauren</Badge> : null}
              </div>
              <p className="max-w-[66ch]">{entry.definition}</p>
              {entry.otherMeanings.length > 0 ? <ul className="max-w-[66ch] list-disc pl-6">{entry.otherMeanings.map((meaning, index) => <li key={index}>{meaning.definition}</li>)}</ul> : null}
              {entry.aliases.length ? <p className="text-sm text-muted-foreground">Alternative forms: {entry.aliases.join(", ")}</p> : null}
              {entry.updatedAt ? (
                <p className="text-sm text-muted-foreground">Last changed by {entry.updatedByName ?? "a reviewer"}, {new Date(entry.updatedAt).toLocaleString()}</p>
              ) : null}
              {changed ? <p className="text-sm text-muted-foreground">Original default: “{entry.defaultDefinition}”</p> : null}
              {editable ? (
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Button type="button" size="sm" variant="outline" onClick={() => open(toForm(entry))}>Edit</Button>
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
            </li>
          );
        })}
      </ul>
    </div>
  );
}
