"use client";

/** Patterns for ordering, sorting and splitting. */
import { ArrowDown, ArrowUp, Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { AnswerField, PatternFrame, usePatternAnswers, type PatternHooks } from "@/components/teaching-patterns/frame";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkSequence, move, shuffled } from "@/content/teaching-patterns/logic.ts";
import { orderFrom, partsFrom } from "@/content/teaching-patterns/responses.ts";
import type { PatternProps } from "@/content/teaching-patterns/schema.ts";

function MoveButtons({ label, index, count, onMove }: { label: string; index: number; count: number; onMove: (by: -1 | 1) => void }) {
  return (
    <>
      <Button size="icon" variant="outline" aria-label={`Move up: ${label}`} disabled={index === 0} onClick={() => onMove(-1)}><ArrowUp aria-hidden /></Button>
      <Button size="icon" variant="outline" aria-label={`Move down: ${label}`} disabled={index === count - 1} onClick={() => onMove(1)}><ArrowDown aria-hidden /></Button>
    </>
  );
}

export function SequenceIt({ goal, steps, extraSteps, onResponse, initial }: PatternProps<"sequence-it"> & PatternHooks) {
  const { answers, setAnswer, setAnswers } = usePatternAnswers({ onResponse, initial });
  const shownSteps = steps.filter((step) => !step.missing);
  const missing = steps.filter((step) => step.missing);
  const byId = new Map([...steps, ...extraSteps].map((step) => [step.id, step.text]));
  const [start] = useState(() => orderFrom(initial?.order, shuffled([...shownSteps, ...extraSteps]).map((step) => step.id), extraSteps.map((step) => step.id)));
  const [kept, setKept] = useState(start.kept);
  const [removed, setRemoved] = useState<string[]>(start.removed);
  const checked = Boolean(answers._checked);

  const update = (nextKept: string[], nextRemoved: string[]) => {
    setKept(nextKept);
    setRemoved(nextRemoved);
    setAnswers({ order: nextKept.join(","), _checked: "" });
  };
  const result = checkSequence(shownSteps.map((step) => step.id), extraSteps.map((step) => step.id), kept, removed);
  const allRight = result.orderRight && result.extrasLeftIn.length === 0 && result.wronglyRemoved.length === 0;

  return (
    <PatternFrame name="Sequence it" title={goal} instruction={`Put the steps in order.${extraSteps.length > 0 ? " Remove any step that does not belong." : ""}`} practice={!onResponse}>
      <ol className="space-y-2.5">
        {kept.map((id, index) => (
          <li key={id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface-elevated p-3">
            <span className="w-7 text-center font-semibold tabular-nums text-muted-foreground">{index + 1}</span>
            <span className="min-w-0 flex-1 basis-48">{byId.get(id)}</span>
            <span className="flex gap-2">
              <MoveButtons label={byId.get(id) ?? ""} index={index} count={kept.length} onMove={(by) => update(move(kept, index, by), removed)} />
              {extraSteps.length > 0 ? <Button size="icon" variant="outline" aria-label={`Remove: ${byId.get(id)}`} onClick={() => update(kept.filter((step) => step !== id), [...removed, id])}><Trash2 aria-hidden /></Button> : null}
            </span>
          </li>
        ))}
      </ol>
      {removed.length > 0 ? (
        <div className="space-y-2">
          <p className="font-semibold text-foreground">Removed</p>
          {removed.map((id) => (
            <div key={id} className="flex items-center gap-3">
              <span className="flex-1 text-muted-foreground line-through">{byId.get(id)}</span>
              <Button size="sm" variant="outline" onClick={() => update([...kept, id], removed.filter((step) => step !== id))}><Undo2 aria-hidden />Put back</Button>
            </div>
          ))}
        </div>
      ) : null}
      {missing.length > 0 ? <AnswerField label={missing.length === 1 ? "One step is missing. What is it, and where does it go?" : `${missing.length} steps are missing. What are they, and where do they go?`} value={answers.missing} onChange={(value) => setAnswer("missing", value)} /> : null}
      <Button variant="outline" onClick={() => setAnswers({ order: kept.join(","), _checked: "yes" })}>Check my order</Button>
      <div role="status" className="space-y-3">
        {checked ? (
          <Alert tone={allRight ? "success" : "warning"}>
            {allRight ? <p>That order is right.</p> : null}
            {result.extrasLeftIn.length > 0 ? <p>There is still at least one step that does not belong.</p> : null}
            {result.wronglyRemoved.length > 0 ? <p>You removed a step that is needed.</p> : null}
            {!result.orderRight ? <p>Some steps are out of order. Try again.</p> : null}
          </Alert>
        ) : null}
        {checked && allRight ? (
          <ul className="space-y-1.5">
            {missing.map((step) => {
              const position = steps.findIndex((candidate) => candidate.id === step.id);
              return <li key={step.id}><strong>Missing step:</strong> {step.text} {position > 0 ? `It comes after “${steps[position - 1].text}”` : "It comes first."}</li>;
            })}
            {extraSteps.map((step) => <li key={step.id}><strong>{step.text}</strong> {step.why}</li>)}
          </ul>
        ) : null}
      </div>
    </PatternFrame>
  );
}

export function ConceptAssociations({ instruction, groups, items, onResponse, initial }: PatternProps<"concept-associations"> & PatternHooks) {
  const { answers, setAnswer, setAnswers } = usePatternAnswers({ onResponse, initial });
  const checked = Boolean(answers._checked);
  const right = items.filter((item) => answers[item.id] === item.groupId).length;
  return (
    <PatternFrame name="Concept associations" title={instruction ?? "Which group does each one belong to?"} practice={!onResponse}>
      <ul className="divide-y divide-border">
        {shuffled(items).map((item) => {
          const chosen = answers[item.id] ?? "";
          const correct = chosen === item.groupId;
          return (
            <li key={item.id} className="space-y-1.5 py-3">
              <label className="flex flex-wrap items-center justify-between gap-3">
                <span className="min-w-0 flex-1 basis-40 font-medium">{item.text}</span>
                <select className="min-h-11 max-w-full rounded-xl border border-input bg-surface-elevated px-3.5 text-base text-foreground focus-visible:ring-3 focus-visible:ring-ring/40" value={chosen} onChange={(event) => setAnswers({ [item.id]: event.target.value, _checked: "" })}>
                  <option value="">Choose a group</option>
                  {groups.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
                </select>
              </label>
              {checked && chosen ? <p className={correct ? "text-sm text-success-foreground" : "text-sm text-warning-foreground"}>{correct ? `Right. ${item.why ?? ""}` : "Not this group. Try again."}</p> : null}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => setAnswer("_checked", "yes")}>Check my groups</Button>
        <p role="status" className="text-sm text-muted-foreground">{checked ? `${right} of ${items.length} right` : ""}</p>
      </div>
    </PatternFrame>
  );
}

type Part = { id: number; text: string };

export function BreakItIntoParts({ task, hint, minimumParts, onResponse, initial }: PatternProps<"break-it-into-parts"> & PatternHooks) {
  const { answers, setAnswer } = usePatternAnswers({ onResponse, initial });
  const [parts, setParts] = useState<Part[]>(() => {
    const saved = partsFrom(initial?.parts);
    return Array.from({ length: Math.max(minimumParts, saved.length) }, (_, id) => ({ id, text: saved[id] ?? "" }));
  });
  const update = (next: Part[]) => {
    setParts(next);
    setAnswer("parts", next.map((part, index) => `${index + 1}. ${part.text}`).join("\n"));
  };
  return (
    <PatternFrame name="Break it into parts" title={task} instruction={hint ?? "Split it into smaller parts. Then put them in the order you would do them."} practice={!onResponse}>
      <ol className="space-y-2.5">
        {parts.map((part, index) => (
          <li key={part.id} className="flex flex-wrap items-center gap-2">
            <span className="w-7 text-center font-semibold tabular-nums text-muted-foreground">{index + 1}</span>
            <Input className="flex-1 basis-48" aria-label={`Part ${index + 1}`} value={part.text} onChange={(event) => update(parts.map((candidate) => (candidate.id === part.id ? { ...candidate, text: event.target.value } : candidate)))} />
            <span className="flex gap-2">
              <MoveButtons label={`part ${index + 1}`} index={index} count={parts.length} onMove={(by) => update(move(parts, index, by))} />
              <Button size="icon" variant="outline" aria-label={`Remove part ${index + 1}`} disabled={parts.length <= minimumParts} onClick={() => update(parts.filter((candidate) => candidate.id !== part.id))}><Trash2 aria-hidden /></Button>
            </span>
          </li>
        ))}
      </ol>
      <Button variant="outline" disabled={parts.length >= 12} onClick={() => update([...parts, { id: Math.max(...parts.map((part) => part.id)) + 1, text: "" }])}><Plus aria-hidden />Add a part</Button>
      <AnswerField label="Why this order?" value={answers.reason} onChange={(value) => setAnswer("reason", value)} />
    </PatternFrame>
  );
}
