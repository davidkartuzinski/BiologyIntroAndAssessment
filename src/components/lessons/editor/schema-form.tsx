"use client";

import { ArrowUp, Plus, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { DefineWordForm } from "@/components/lessons/editor/define-word";
import { ImageField, type ImageValue } from "@/components/lessons/editor/image-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { emptyValue, youTubeUrl, type FieldSchema } from "@/lib/lessons/form-schema";
import { addTerm, type KnownWord } from "@/lib/lessons/words";
import { fieldName } from "@/lib/lessons/working";

/**
 * A form for any part of a lesson, drawn from the lesson format. It hides the
 * fields a writer never types, and keeps them as they are.
 */

type Values = Record<string, unknown>;
type Option = { value: string; label: string };
/** Lists to choose from, for fields that point at something else in the lesson, by field name. */
export type Choices = Record<string, Option[]>;

const HIDDEN = new Set(["id", "type", "pattern", "patternVersion", "sourceIds", "question", "numericColumns"]);

const HELP: Record<string, string> = { url: "Starting with https." };
const asObject = (value: unknown): Values => (value && typeof value === "object" && !Array.isArray(value) ? (value as Values) : {});
const isImage = (schema: FieldSchema) => Boolean(schema.properties?.alt && schema.properties.credit);

type FieldProps = { name: string; schema: FieldSchema; value: unknown; required: boolean; onChange: (value: unknown) => void; choices: Choices; title?: string; help?: string };

function ListField({ name, schema, value, required, onChange, choices, help }: FieldProps) {
  const items = Array.isArray(value) ? value : [];
  const item = schema.items ?? {};
  const small = item.type === "string";
  const options = choices[name];
  if (options) {
    return (
      <fieldset className="space-y-1">
        <legend className="font-semibold">{fieldName(name)}</legend>
        {options.length === 0 ? <p className="text-muted-foreground">There are none in this lesson yet.</p> : options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-5 accent-primary" checked={items.includes(option.value)} onChange={(event) => onChange(event.target.checked ? [...items, option.value] : items.filter((other) => other !== option.value))} />
            {option.label}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">{fieldName(name)}{required ? "" : " (optional)"}</legend>
      {help ? <p className="text-muted-foreground">{help}</p> : null}
      {items.map((entry, index) => {
        const place = `${fieldName(name)} ${index + 1}`;
        return (
          <div key={typeof asObject(entry).id === "string" ? String(asObject(entry).id) : index} className={small ? "flex items-start gap-1" : "space-y-4 border-l-2 border-border pl-4"}>
            <div className="min-w-0 flex-1">
              {small
                ? <TextBox schema={item} value={entry} ariaLabel={place} onChange={(next) => onChange(items.map((other, position) => (position === index ? next : other)))} />
                : <SchemaForm schema={item} value={asObject(entry)} choices={choices} onChange={(next) => onChange(items.map((other, position) => (position === index ? next : other)))} />}
            </div>
            <div className="flex shrink-0">
              {index > 0 ? <Button variant="ghost" size="icon" aria-label={`Move up: ${place}`} onClick={() => onChange(items.map((other, position) => (position === index - 1 ? entry : position === index ? items[index - 1] : other)))}><ArrowUp aria-hidden /></Button> : null}
              <Button variant="ghost" size="icon" aria-label={`Remove: ${place}`} onClick={() => onChange(items.filter((_, position) => position !== index))}><X aria-hidden /></Button>
            </div>
          </div>
        );
      })}
      {schema.maxItems === undefined || items.length < schema.maxItems
        ? <Button variant="outline" size="sm" onClick={() => onChange([...items, emptyValue(item)])}><Plus aria-hidden />Add{items.length > 0 ? " another" : ""}</Button>
        : <p className="text-muted-foreground">That is the most it can hold.</p>}
    </fieldset>
  );
}

function TextBox({ id, schema, value, ariaLabel, describedBy, onChange }: { id?: string; schema: FieldSchema; value: unknown; ariaLabel?: string; describedBy?: string; onChange: (value: string) => void }) {
  const shared = { id, value: typeof value === "string" ? value : "", maxLength: schema.maxLength, "aria-label": ariaLabel, "aria-describedby": describedBy };
  return (schema.maxLength ?? 0) > 300
    ? <Textarea {...shared} rows={3} onChange={(event) => onChange(event.target.value)} />
    : <Input {...shared} onChange={(event) => onChange(event.target.value)} />;
}

function Field(props: FieldProps) {
  const { name, schema, value, required, onChange, choices } = props;
  const id = useId();
  const help = props.help ?? HELP[name] ?? schema.description;
  const optional = required ? "" : " (optional)";
  if (schema.type === "array") return <ListField {...props} help={help} />;
  if (schema.type === "object") {
    if (value === undefined && !required) return <Button variant="outline" size="sm" onClick={() => onChange(emptyValue(schema))}><Plus aria-hidden />Add: {fieldName(name).toLowerCase()}</Button>;
    return (
      <fieldset className="space-y-4">
        {isImage(schema) && required ? null : <legend className="font-semibold">{fieldName(name)}</legend>}
        {isImage(schema) ? <ImageField value={asObject(value) as ImageValue} onChange={onChange} /> : <SchemaForm schema={schema} value={asObject(value)} choices={choices} onChange={onChange} />}
        {required ? null : <Button variant="outline" size="sm" onClick={() => onChange(undefined)}>Remove: {fieldName(name).toLowerCase()}</Button>}
      </fieldset>
    );
  }
  if (schema.type === "boolean") {
    return (
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={value === true} onChange={(event) => onChange(event.target.checked)} />
        <span><span className="font-semibold">{fieldName(name)}.</span> {help?.replace(/^true = /, "Tick to ")}</span>
      </label>
    );
  }
  const options = choices[name] ?? schema.enum?.map((option) => ({ value: option, label: fieldName(option) }));
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-semibold">{props.title ?? fieldName(name)}{optional}</label>
      {help ? <p id={`${id}-help`} className="text-muted-foreground">{help}</p> : null}
      {options ? (
        <select id={id} className="min-h-11 w-full border border-input bg-surface-elevated px-3" value={String(value ?? "")} onChange={(event) => onChange(event.target.value)}>
          {options.some((option) => option.value === value) ? null : <option value="">Choose one</option>}
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      ) : schema.type === "integer" ? (
        <Input id={id} type="number" min={schema.minimum} max={schema.maximum} aria-describedby={help ? `${id}-help` : undefined} value={typeof value === "number" ? value : ""} onChange={(event) => onChange(event.target.value === "" ? undefined : Math.round(Number(event.target.value)))} />
      ) : (
        <TextBox id={id} schema={schema} value={value} describedBy={help ? `${id}-help` : undefined} onChange={onChange} />
      )}
    </div>
  );
}

export function SchemaForm({ schema, value, onChange, choices = {}, only }: { schema: FieldSchema; value: Values; onChange: (value: Values) => void; choices?: Choices; only?: string[] }) {
  // Items point at the groups of the same activity, which may still be changing.
  const groups: Choices = Array.isArray(value.groups) ? { groupId: value.groups.map((group) => ({ value: String(asObject(group).id), label: String(asObject(group).label || "Unnamed group") })) } : {};
  const set = (key: string, next: unknown, required: boolean) => {
    const changed = { ...value, [key]: next };
    // An optional field that is emptied is left out of the lesson.
    if (next === undefined || (!required && next === "")) delete changed[key];
    onChange(changed);
  };
  return (
    <div className="space-y-6">
      {Object.entries(schema.properties ?? {}).filter(([key]) => (only ? only.includes(key) : !HIDDEN.has(key))).map(([key, field]) => {
        const required = schema.required?.includes(key) ?? false;
        return <Field key={key} name={key} schema={field} value={value[key]} required={required} choices={{ ...choices, ...groups }} onChange={(next) => set(key, next, required)} />;
      })}
    </div>
  );
}

/** A video link is put into the form a lesson keeps as soon as it is recognised. */
export function VideoForm({ schema, value, onChange }: { schema: FieldSchema; value: Values; onChange: (value: Values) => void }) {
  const fields = { ...schema, properties: { ...schema.properties, url: { ...schema.properties?.url, description: undefined } } };
  return <SchemaForm schema={fields} value={value} onChange={(next) => onChange({ ...next, url: typeof next.url === "string" ? youTubeUrl(next.url) : next.url })} />;
}

/** The words to learn first. A new word starts from a meaning in the glossary or the open dictionary. */
export function WordsForm({ schema, value, onChange, glossary, onChoosing }: { schema: FieldSchema; value: Values; onChange: (value: Values) => void; glossary: KnownWord[]; onChoosing: (choosing: boolean) => void }) {
  // The word that is being chosen: "" for a new one, null when none is.
  const [choosing, setWord] = useState<string | null>(null);
  const setChoosing = (word: string | null) => {
    setWord(word);
    onChoosing(word !== null);
  };
  // Held still while a word is chosen, so that the choice does not start again.
  const terms = useMemo(() => (Array.isArray(value.terms) ? value.terms.map(asObject).filter((word) => word.term).map((word) => ({ ...word, term: String(word.term), definition: String(word.definition ?? "") })) : []), [value.terms]);
  const full = Array.isArray(value.terms) && value.terms.length >= 12;
  return (
    <div className="space-y-6">
      <p className="text-muted-foreground">The words and their meanings go into the glossary when you publish the lesson. Words that are only mentioned don’t belong here: give them a tooltip instead.</p>
      {choosing !== null ? (
        <div className="border-l-2 border-primary pl-4">
          <DefineWordForm
            start={choosing}
            inLesson={terms}
            glossary={glossary}
            places={false}
            onDone={(word) => {
              const added = addTerm({ type: "teaching-pattern", props: value }, word);
              if (added) onChange(added.props as Values);
              setChoosing(null);
            }}
            onCancel={() => setChoosing(null)}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {full ? null : <Button variant="outline" onClick={() => setChoosing("")}><Plus aria-hidden />Look up a word and add it</Button>}
          {terms.length > 0 ? (
            <div className="space-y-2">
              <p className="font-semibold">Compare a word with the dictionary</p>
              <p className="text-muted-foreground">Your own meaning comes first. Keep it, change it, or choose another.</p>
              <div className="flex flex-wrap gap-2">{terms.map((word, index) => <Button key={index} variant="outline" size="sm" onClick={() => setChoosing(word.term)}>{word.term}</Button>)}</div>
            </div>
          ) : null}
        </div>
      )}
      {choosing === null ? <SchemaForm schema={schema} value={value} onChange={onChange} /> : null}
    </div>
  );
}

/** Rows and columns to type into. */
export function TableForm({ value, onChange }: { value: Values; onChange: (value: Values) => void }) {
  const id = useId();
  const cells = (row: unknown): string[] => (Array.isArray(row) ? row.map(String) : []);
  const headers = cells(value.headers);
  const rows = Array.isArray(value.rows) ? value.rows.map(cells) : [];
  const numeric = Array.isArray(value.numericColumns) ? value.numericColumns.map(Number) : [];
  const put = (list: string[], index: number, text: string) => list.map((cell, position) => (position === index ? text : cell));
  const removeColumn = (column: number) =>
    onChange({
      ...value,
      headers: headers.filter((_, index) => index !== column),
      rows: rows.map((row) => row.filter((_, index) => index !== column)),
      numericColumns: numeric.filter((index) => index !== column).map((index) => (index > column ? index - 1 : index)),
    });
  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <label htmlFor={id} className="block font-semibold">Title above the table (optional)</label>
        <Input id={id} value={String(value.caption ?? "")} onChange={(event) => { const { caption: _old, ...rest } = value; void _old; onChange(event.target.value ? { ...rest, caption: event.target.value } : rest); }} />
      </div>
      <p className="text-muted-foreground">Stars make *italics* and **bold**.</p>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              {headers.map((header, column) => (
                <th key={column} className="min-w-40 p-1 align-top">
                  <Input aria-label={`Column ${column + 1}, heading`} className="font-semibold" value={header} onChange={(event) => onChange({ ...value, headers: put(headers, column, event.target.value) })} />
                  {headers.length > 1 ? <Button variant="ghost" size="sm" onClick={() => removeColumn(column)}>Remove column</Button> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, column) => <td key={column} className="p-1"><Input aria-label={`Row ${index + 1}, column ${column + 1}`} value={cell} onChange={(event) => onChange({ ...value, rows: rows.map((other, position) => (position === index ? put(other, column, event.target.value) : other)) })} /></td>)}
                <td><Button variant="ghost" size="icon" aria-label={`Remove row ${index + 1}`} onClick={() => onChange({ ...value, rows: rows.filter((_, position) => position !== index) })}><X aria-hidden /></Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" size="sm" onClick={() => onChange({ ...value, rows: [...rows, headers.map(() => "")] })}><Plus aria-hidden />Add a row</Button>
        <Button variant="outline" size="sm" onClick={() => onChange({ ...value, headers: [...headers, ""], rows: rows.map((row) => [...row, ""]) })}><Plus aria-hidden />Add a column</Button>
      </div>
    </div>
  );
}
