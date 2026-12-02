"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Options and a plain-language summary shown before the download starts. */
export type ExportLearner = { id: string; name: string; test: boolean };

export function ExportForm({ learners }: { learners: ExportLearner[] }) {
  const real = learners.filter((learner) => !learner.test);
  const testAccounts = learners.filter((learner) => learner.test);
  const [images, setImages] = useState(false);
  const [guidance, setGuidance] = useState(false);
  const [neutral, setNeutral] = useState(false);
  // Test accounts are excluded unless chosen on purpose.
  const [useTest, setUseTest] = useState(real.length === 0 && testAccounts.length > 0);
  const choices = useTest ? testAccounts : real;
  const [learnerId, setLearnerId] = useState(choices[0]?.id ?? "");
  const selected = choices.find((learner) => learner.id === learnerId) ?? choices[0];
  const learnerName = selected?.name ?? "the learner";

  return (
    <form method="get" action="/api/review/export" className="space-y-6 text-sm">
      <input type="hidden" name="format" value={images ? "zip" : "md"} />
      {useTest ? <input type="hidden" name="test" value="1" /> : null}
      <fieldset className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <legend className="font-heading text-lg font-semibold text-foreground">Learner</legend>
        {choices.length ? (
          <label className="flex flex-wrap items-center gap-3">
            <span className="font-semibold">Export</span>
            <select
              name="learner"
              value={selected?.id ?? ""}
              onChange={(event) => setLearnerId(event.target.value)}
              className="min-h-11 rounded-xl border border-input bg-surface-elevated px-3.5 py-2 text-sm text-foreground"
            >
              {choices.map((learner) => (
                <option key={learner.id} value={learner.id}>
                  {learner.name}{learner.test ? " (test account)" : ""}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="text-sm text-muted-foreground">{useTest ? "No test accounts are assigned to you." : "No real learners are assigned to you."}</p>
        )}
        {testAccounts.length ? (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 pt-1">
            <input
              type="checkbox"
              checked={useTest}
              onChange={(event) => {
                setUseTest(event.target.checked);
                setLearnerId((event.target.checked ? testAccounts : real)[0]?.id ?? "");
              }}
              className="mt-1 size-5 shrink-0 accent-primary"
            />
            <span>Export a test account (for testing only — the report is marked TEST ACCOUNT)</span>
          </label>
        ) : null}
      </fieldset>
      <fieldset className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-2xs">
        <legend className="font-heading text-lg font-semibold text-foreground">Options</legend>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" checked={neutral} onChange={(event) => setNeutral(event.target.checked)} name="label" value="neutral" className="mt-1 size-5 shrink-0 accent-primary" />
          <span>Use a neutral label (“Learner A”) instead of “{learnerName}”</span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" checked={images} onChange={(event) => setImages(event.target.checked)} className="mt-1 size-5 shrink-0 accent-primary" />
          <span>Include attached images (downloads a ZIP with the report, the photos, and a manifest)</span>
        </label>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input type="checkbox" checked={guidance} onChange={(event) => setGuidance(event.target.checked)} name="guidance" value="1" className="mt-1 size-5 shrink-0 accent-primary" />
          <span>Include private reviewer guidance for the introductory questions — not learner-facing</span>
        </label>
      </fieldset>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-6" aria-live="polite">
        <h2 className="font-heading text-lg font-semibold text-foreground">This download will contain</h2>
        <ul className="list-disc space-y-1.5 pl-6 text-foreground">
          <li>Learner shown as: {neutral ? "Learner A" : learnerName}</li>
          <li>Every question in order, with the full question wording and section</li>
          <li>The learner’s latest submitted answer, word for word, with support used, unclear words, and submission date</li>
          <li>Review outcomes, reviewer name and date, and your full written feedback</li>
          <li>Earlier attempts and their own reviews, in a separate history section for each question</li>
          <li>Unsubmitted drafts: not included</li>
          <li>Images: {images ? "included as files in the ZIP" : "listed by name only, not included"}</li>
          <li>Private reviewer guidance for the introductory questions: {guidance ? "included and clearly labelled" : "not included"}</li>
          <li>
            <strong>Placement Test section: always includes private reviewer guidance</strong> (answer key, model answers, key points, teaching
            notes). <strong>Do not share this file with the learner.</strong>
          </li>
          {useTest ? <li><strong>Test account:</strong> the report is marked TEST ACCOUNT and is not evidence for course planning.</li> : null}
          <li>Not included: email addresses, account IDs, passwords, tokens, or viewing links</li>
        </ul>
        <p className="text-sm text-muted-foreground">
          Downloading does not change anything: submissions, reviews, the review queue, and Lauren’s “new feedback” markers stay
          exactly as they are. Treat the file as private and store it securely.
        </p>
      </section>
      <Button type="submit" size="lg" disabled={!selected}>{images ? "Download ZIP" : "Download Markdown report"}</Button>
    </form>
  );
}
