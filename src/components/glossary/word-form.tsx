"use client";

import { ArrowUp, ExternalLink, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { markReviewedAction, saveGlossaryEntryAction, type GlossaryResult } from "@/app/study/glossary-actions";
import { DictionaryMeanings } from "@/components/glossary/dictionary-meanings";
import { GlossaryTerm } from "@/components/glossary/glossary-term";
import { WordLessons } from "@/components/glossary/word-lessons";
import { ImageField, type ImageValue } from "@/components/lessons/editor/image-field";
import { StatusToast } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { meaningsOf, type GlossaryEntry } from "@/lib/glossary/logic";
import { site, subjects } from "@/site/site";

/** Undefined means that the field is closed. "key" stays with a meaning when it moves. */
type MeaningForm = { key: string; definition: string; examples: string[]; note?: string; image?: ImageValue };
type Form = { subject: string; term: string; aliases: string; origin: string; active: boolean; meanings: MeaningForm[] };

const MOST_EXAMPLES = 5;
const blank = (key: string): MeaningForm => ({ key, definition: "", examples: [] });
const toForm = (entry?: GlossaryEntry): Form => ({
  subject: entry?.subject ?? subjects[0].id,
  term: entry?.term ?? "",
  aliases: entry?.aliases.join(", ") ?? "",
  origin: entry?.origin ?? "",
  active: entry?.active ?? true,
  meanings: entry ? meaningsOf(entry).map(({ definition, examples = [], note, image }, index) => ({ key: String(index), definition, examples, note, image })) : [blank("0")],
});
const newKey = () => crypto.randomUUID();
const move = <T,>(items: T[], index: number, to: number) => {
  const next = items.filter((_, position) => position !== index);
  next.splice(to, 0, items[index]);
  return next;
};

function MeaningFields({ meaning, index, onChange, onFirst, onRemove }: { meaning: MeaningForm; index: number; onChange: (meaning: MeaningForm) => void; onFirst: () => void; onRemove?: () => void }) {
  const id = useId();
  const name = index === 0 ? "First meaning" : `Meaning ${index + 1}`;
  const { examples, note, image } = meaning;
  return (
    <fieldset className="space-y-4 rounded-xl border border-border p-4">
      <legend className="px-1.5 font-semibold">{name}</legend>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-definition`} className="block text-sm font-semibold">Definition</label>
        {index === 0 ? <p id={`${id}-first`} className="text-sm text-muted-foreground">Shown when a lesson doesn’t say which meaning applies.</p> : null}
        <Textarea id={`${id}-definition`} aria-describedby={index === 0 ? `${id}-first` : undefined} rows={3} maxLength={1000} value={meaning.definition} onChange={(event) => onChange({ ...meaning, definition: event.target.value })} />
      </div>
      {examples.map((example, at) => (
        <div key={at} className="space-y-1.5">
          <label htmlFor={`${id}-example-${at}`} className="block text-sm font-semibold">Example sentence{examples.length > 1 ? ` ${at + 1}` : ""}</label>
          <div className="flex gap-1">
            <Input id={`${id}-example-${at}`} maxLength={300} value={example} onChange={(event) => onChange({ ...meaning, examples: examples.map((other, position) => (position === at ? event.target.value : other)) })} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove example sentence ${at + 1} of ${name}`} onClick={() => onChange({ ...meaning, examples: examples.filter((_, position) => position !== at) })}><X aria-hidden /></Button>
          </div>
        </div>
      ))}
      {note === undefined ? null : (
        <div className="space-y-1.5">
          <label htmlFor={`${id}-note`} className="block text-sm font-semibold">Note</label>
          <div className="flex items-start gap-1">
            <Textarea id={`${id}-note`} rows={2} maxLength={2000} placeholder="Such as its plural, or a common mix-up" value={note} onChange={(event) => onChange({ ...meaning, note: event.target.value })} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove the note of ${name}`} onClick={() => onChange({ ...meaning, note: undefined })}><X aria-hidden /></Button>
          </div>
        </div>
      )}
      {image === undefined ? null : (
        <div className="space-y-4 border-l-2 border-border pl-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold">Picture</p>
            <Button type="button" variant="outline" size="sm" aria-label={`Remove the picture of ${name}`} onClick={() => onChange({ ...meaning, image: undefined })}>Remove picture</Button>
          </div>
          <ImageField value={image} onChange={(next) => onChange({ ...meaning, image: next })} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {examples.length < MOST_EXAMPLES ? <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...meaning, examples: [...examples, ""] })}><Plus aria-hidden />Example sentence</Button> : null}
        {note === undefined ? <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...meaning, note: "" })}><Plus aria-hidden />Note</Button> : null}
        {image === undefined ? <Button type="button" variant="outline" size="sm" onClick={() => onChange({ ...meaning, image: {} })}><Plus aria-hidden />Picture</Button> : null}
        {index > 0 ? <Button type="button" variant="ghost" size="sm" aria-label={`Make ${name} the first one`} onClick={onFirst}><ArrowUp aria-hidden />Make it the first</Button> : null}
        {onRemove ? <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${name}`} onClick={onRemove}><X aria-hidden />Remove</Button> : null}
      </div>
    </fieldset>
  );
}

/** Edits one word where it stands in the list, or adds a new one. */
export function WordForm({ entry, onDirty, onAdded, onClose }: { entry?: GlossaryEntry; onDirty: (dirty: boolean) => void; onAdded: (id: string) => void; onClose: () => void }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [form, setForm] = useState<Form>(() => toForm(entry));
  const [saved, setSaved] = useState(form);
  const [renamed, setRenamed] = useState<{ before: string; now: string }[]>([]);
  const [result, setResult] = useState<GlossaryResult | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const [meaningsSaved, setMeaningsSaved] = useState(() => (entry ? meaningsOf(entry) : []));

  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => { heading.current?.focus(); }, []);

  const change = (part: Partial<Form>) => {
    setForm((before) => ({ ...before, ...part }));
    setResult(null);
  };
  const setMeanings = (meanings: MeaningForm[]) => change({ meanings });

  function save() {
    startTransition(async () => {
      // An opened picture that was left empty is no picture.
      const meanings = form.meanings.map(({ definition, examples, note, image }) => ({ definition, examples, note, image: image && (image.url || image.alt) ? image : undefined }));
      const outcome = await saveGlossaryEntryAction({ id: entry?.id, ...form, meanings }).catch((): GlossaryResult => ({ ok: false, message: "The site can’t be reached. Please try again." }));
      if (outcome.ok) {
        // A meaning that was emptied is gone, and so are empty examples and notes.
        const kept = form.meanings.filter((meaning) => meaning.definition.trim()).map((meaning) => ({
          ...meaning, definition: meaning.definition.trim(), examples: meaning.examples.map((example) => example.trim()).filter(Boolean),
          note: meaning.note?.trim() || undefined, image: meaning.image?.url ? meaning.image : undefined,
        }));
        const next = { ...form, meanings: kept };
        setRenamed((before) => {
          const changes = saved.meanings.flatMap((old) => {
            const now = kept.find((meaning) => meaning.key === old.key)?.definition;
            return now && now !== old.definition ? [{ before: old.definition, now }] : [];
          });
          // A meaning changed twice still leads from its first wording to the newest one.
          return [...before.map((past) => ({ ...past, now: changes.find((later) => later.before === past.now)?.now ?? past.now })), ...changes];
        });
        setForm(next);
        setSaved(next);
        setMeaningsSaved(kept.map(({ definition }) => ({ definition })));
        if (!entry && outcome.id) onAdded(outcome.id);
      }
      setResult(outcome);
    });
  }

  const first = form.meanings[0]?.definition.trim();
  const { term } = form;
  return (
    <section className="space-y-6" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} ref={heading} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">{entry ? `Edit “${saved.term}”` : "Add a word or phrase"}</h2>
      {entry ? <a href={`#${id}-lessons`} className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">See the lessons that teach it</a> : null}
      <form className="space-y-6" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-term`} className="block text-sm font-semibold">Word or phrase</label>
            <Input id={`${id}-term`} required maxLength={80} value={term} onChange={(event) => change({ term: event.target.value })} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor={`${id}-aliases`} className="block text-sm font-semibold">Other forms (optional)</label>
            <Input id={`${id}-aliases`} value={form.aliases} onChange={(event) => change({ aliases: event.target.value })} placeholder="for example: cells, cellular" />
          </div>
        </div>

        <div className="space-y-4">
          {form.meanings.map((meaning, index) => (
            <MeaningFields
              key={meaning.key}
              meaning={meaning}
              index={index}
              onChange={(next) => setMeanings(form.meanings.map((other) => (other.key === meaning.key ? next : other)))}
              onFirst={() => setMeanings(move(form.meanings, index, 0))}
              onRemove={form.meanings.length > 1 ? () => setMeanings(form.meanings.filter((other) => other.key !== meaning.key)) : undefined}
            />
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => setMeanings([...form.meanings, blank(newKey())])}><Plus aria-hidden />Write another meaning</Button>
        </div>

        <DictionaryMeanings
          term={term}
          start={entry?.term ?? ""}
          used={form.meanings.map((meaning) => meaning.definition)}
          onAdd={({ definition, examples }) => {
            const found = { key: newKey(), definition: definition.slice(0, 1000), examples: examples.slice(0, MOST_EXAMPLES).map((example) => example.slice(0, 300)) };
            // An empty meaning is filled first.
            const empty = form.meanings.findIndex((meaning) => !meaning.definition.trim());
            setMeanings(empty < 0 ? [...form.meanings, found] : form.meanings.map((meaning, index) => (index === empty ? { ...meaning, ...found, key: meaning.key } : meaning)));
          }}
        />

        <div className="space-y-1.5">
          <label htmlFor={`${id}-origin`} className="block text-sm font-semibold">Where the word comes from (optional)</label>
          <Input id={`${id}-origin`} maxLength={300} value={form.origin} onChange={(event) => change({ origin: event.target.value })} placeholder="for example: From the Greek for spider." />
          {term.trim() ? (
            <a className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary underline underline-offset-4" href={`${site.dictionary.url}${encodeURIComponent(term.trim().toLowerCase())}`} target="_blank" rel="noopener noreferrer">
              Look it up in {site.dictionary.name}<ExternalLink aria-hidden className="size-4" /><span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </div>

        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div className="space-y-1.5">
            <label htmlFor={`${id}-subject`} className="block text-sm font-semibold">Subject</label>
            <select id={`${id}-subject`} value={form.subject} onChange={(event) => change({ subject: event.target.value })} className="min-h-11 rounded-md border border-input bg-surface-elevated px-3 text-foreground">
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={form.active} onChange={(event) => change({ active: event.target.checked })} className="size-5 accent-primary" />
            <span>Active (shown to students of this subject)</span>
          </label>
        </div>

        {term.trim() && first ? <p>In a lesson: … <GlossaryTerm text={term.trim()} term={term.trim()} definition={first} /> …</p> : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending || !dirty}>{pending ? "Saving…" : "Save"}</Button>
          {entry && !entry.reviewedAt && !dirty ? <Button type="button" variant="outline" disabled={pending} onClick={() => startTransition(async () => setResult(await markReviewedAction(entry.id)))}>It’s right, mark as reviewed</Button> : null}
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          {dirty ? <span className="text-sm text-muted-foreground">Unsaved changes</span> : null}
        </div>
        {result ? <StatusToast tone={result.ok ? "success" : "error"} role={result.ok ? "status" : "alert"}>{result.message}</StatusToast> : null}
      </form>
      {entry ? <div id={`${id}-lessons`} className="scroll-mt-20"><WordLessons entryId={entry.id} subject={saved.subject} meanings={meaningsSaved} renamed={renamed} unsaved={dirty} /></div> : null}
    </section>
  );
}
