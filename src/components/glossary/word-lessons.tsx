"use client";

import { useEffect, useState } from "react";
import { updateLessonsAction, wordLessonsAction } from "@/app/study/glossary-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LessonPlace, LessonUpdated, PlaceInLesson } from "@/lib/glossary/lessons";
import { sameText, type GlossaryMeaning } from "@/lib/glossary/logic";

const linkStyle = "inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4";
const newTab = { target: "_blank", rel: "noopener noreferrer" } as const;
const spotKey = (lesson: LessonPlace, spot: PlaceInLesson) => [lesson.id, spot.blockId, spot.termId, spot.meaningId ?? ""].join("/");
const short = (text: string) => (text.length > 70 ? `${text.slice(0, 70).trimEnd()}…` : text);

/**
 * The lessons that teach a word, with links, and the offer to put the meanings
 * of the glossary into them. "renamed" says what a meaning said before it was
 * changed here, so that the lessons that still say that are suggested.
 */
export function WordLessons({ entryId, subject, meanings, renamed, unsaved }: { entryId: string; subject: string; meanings: GlossaryMeaning[]; renamed: { before: string; now: string }[]; unsaved: boolean }) {
  const [loaded, setLoaded] = useState<Awaited<ReturnType<typeof wordLessonsAction>> | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<LessonUpdated[] | string | null>(null);
  const [round, setRound] = useState(0);

  // Read again after every save, because the meanings may have changed.
  useEffect(() => {
    let current = true;
    wordLessonsAction(entryId).catch(() => ({ ok: false, message: "The lessons could not be read. Please try again." }) as const).then((result) => { if (current) setLoaded(result); });
    return () => { current = false; };
  }, [entryId, meanings, round]);

  const lessonPath = (lesson: { id: string }, spot?: PlaceInLesson) => `${subject}/${lesson.id}${spot ? `#${spot.blockId}` : ""}`;

  if (!loaded) return <p role="status" className="text-muted-foreground">Looking for the lessons that teach this word…</p>;
  if (!loaded.ok) return <Alert tone="warning">{loaded.message}</Alert>;

  /** What the list starts with: a meaning that only lacks an example or picture, or the new wording of a changed one. */
  const suggested = (spot: PlaceInLesson) => {
    const now = renamed.findLast((change) => sameText(change.before, spot.definition))?.now;
    return meanings.find((meaning) => sameText(meaning.definition, spot.definition))?.definition ?? meanings.find((meaning) => meaning.definition === now)?.definition ?? "";
  };
  const open = (lesson: LessonPlace) => !lesson.old && !lesson.unfinished;
  const chosen = (lesson: LessonPlace, spot: PlaceInLesson) => {
    const choice = choices[spotKey(lesson, spot)];
    if (choice !== undefined && (choice === "" || meanings.some((meaning) => meaning.definition === choice))) return choice;
    return spot.has === null ? suggested(spot) : "";
  };
  const updates = loaded.lessons.filter(open).flatMap((lesson) => {
    const spots = lesson.spots.filter((spot) => spot.has === null && chosen(lesson, spot)).map((spot) => ({ blockId: spot.blockId, termId: spot.termId, meaningId: spot.meaningId, definition: chosen(lesson, spot) }));
    return spots.length > 0 ? [{ id: lesson.id, version: lesson.version, spots }] : [];
  });
  const differs = loaded.lessons.some((lesson) => open(lesson) && lesson.spots.some((spot) => spot.has === null));

  async function update() {
    setBusy(true);
    const result = await updateLessonsAction(entryId, updates).catch(() => ({ ok: false, message: "The site can’t be reached. Please try again." }) as const);
    setDone(result.ok ? result.lessons : result.message);
    setChoices({});
    setBusy(false);
    setRound((before) => before + 1);
  }

  return (
    <section aria-label="Lessons that teach this word" className="space-y-4">
      <div className="space-y-1">
        <h3 className="font-heading text-lg font-semibold">Lessons that teach this word</h3>
        <p className="text-muted-foreground">
          {loaded.lessons.length === 0
            ? "No saved lesson has it in “Learn the words first” yet."
            : "Each lesson keeps its own copy of a meaning, so saving a word here doesn’t change these lessons. You can update them below."}
        </p>
      </div>
      <ul className="divide-y divide-border">
        {loaded.lessons.map((lesson) => (
          <li key={`${lesson.id}/${lesson.version}`} className="space-y-2 py-3">
            <div className="flex flex-wrap items-center gap-x-3">
              <span className="font-semibold">{lesson.title}</span>
              <span className="text-sm text-muted-foreground">version {lesson.version}</span>
              {lesson.shown ? <Badge variant="info">Students read this</Badge> : <Badge variant="secondary">Draft</Badge>}
            </div>
            {lesson.spots.map((spot) => (
              <div key={spotKey(lesson, spot)} className="space-y-1.5 border-l-2 border-border pl-4">
                <p>
                  <a {...newTab} className={linkStyle} href={`/study/${lesson.old ? "lessons" : "review/lessons/lesson"}/${lessonPath(lesson, spot)}`}>
                    {spot.pattern}, in “{spot.section}”<span className="sr-only"> of {lesson.title} (opens in a new tab)</span>
                  </a>
                </p>
                <p>{spot.meaningId ? <span className="text-muted-foreground">Shown as another meaning: </span> : null}{spot.definition}</p>
                {spot.has !== null ? <p className="text-sm text-muted-foreground">Up to date.</p> : !open(lesson) ? null : (
                  <label className="block space-y-1.5">
                    <span className="block text-sm font-semibold">{meanings.some((meaning) => sameText(meaning.definition, spot.definition)) ? "The glossary now has more for this meaning than the lesson" : "The glossary says something else"}</span>
                    <select className="min-h-11 w-full rounded-md border border-input bg-surface-elevated px-3" value={chosen(lesson, spot)} disabled={busy} onChange={(event) => setChoices({ ...choices, [spotKey(lesson, spot)]: event.target.value })}>
                      <option value="">Leave this lesson as it is</option>
                      {meanings.map((meaning, index) => <option key={index} value={meaning.definition}>Use: {short(meaning.definition)}</option>)}
                    </select>
                  </label>
                )}
              </div>
            ))}
            {lesson.old ? <p className="text-sm text-muted-foreground">Students still read this older version. Publish the newest one to replace it.</p> : null}
            {lesson.unfinished && !lesson.old ? (
              <p className="text-sm">This lesson has unfinished writing, so it can’t be updated from here. <a {...newTab} className={linkStyle} href={`/study/review/lessons/edit/${lessonPath(lesson)}`}>Edit the lesson<span className="sr-only"> {lesson.title} (opens in a new tab)</span></a></p>
            ) : null}
          </li>
        ))}
      </ul>
      {differs ? (
        <div className="space-y-2">
          <Button disabled={busy || unsaved || updates.length === 0} onClick={() => void update()}>{busy ? "Updating…" : updates.length > 1 ? `Update ${updates.length} lessons` : updates.length === 1 ? "Update 1 lesson" : "Update lessons"}</Button>
          <p className="text-sm text-muted-foreground">{unsaved ? "Save the word first." : "Each lesson gets a new draft. Students see no change until you publish it. Examples, notes and pictures that the glossary doesn’t have stay as they are in the lesson."}</p>
        </div>
      ) : null}
      <div role="status" className="space-y-2">
        {typeof done === "string" ? <Alert tone="error">{done}</Alert> : done?.map((lesson) => (
          <Alert key={lesson.id} tone={lesson.ok ? "success" : "warning"}>
            {lesson.title}: {lesson.ok ? <>saved as draft version {lesson.version}. <a {...newTab} className="font-semibold underline underline-offset-4" href={`/study/review/lessons/lesson/${lessonPath(lesson)}`}>Check and publish it<span className="sr-only">: {lesson.title} (opens in a new tab)</span></a></> : lesson.message}
          </Alert>
        ))}
      </div>
    </section>
  );
}
