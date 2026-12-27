"use client";

import "@blocknote/mantine/style.css";
import "./lesson-editor.css";

import { en } from "@blocknote/core/locales";
import { BlockNoteView } from "@blocknote/mantine";
import { BasicTextStyleButton, BlockTypeSelect, CreateLinkButton, FormattingToolbar, FormattingToolbarController, useBlockNoteEditor, useComponentsContext, useCreateBlockNote } from "@blocknote/react";
import { Heading, Info, List, ListOrdered, Pilcrow, Quote, SquareSplitVertical, WholeWord } from "lucide-react";
import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { finishLessonAction, saveWorkingAction, type SaveResult } from "@/app/study/lesson-editor-actions";
import { CardContext, editorSchema } from "@/components/lessons/editor/card";
import { DefineWordSheet, type DefinePlace } from "@/components/lessons/editor/define-word";
import { DiscardButton } from "@/components/lessons/editor/working-copy-forms";
import { InsertButtons, SlashMenu } from "@/components/lessons/editor/insert-menu";
import { SchemaForm, TableForm, VideoForm, WordsForm, type Choices } from "@/components/lessons/editor/schema-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cardData, editorToLesson, lessonToEditor, type EditorBlock } from "@/lib/lessons/editor-blocks";
import { tidyHtml, tidyMarkdown } from "@/lib/lessons/editor-paste";
import type { LessonEditor as Editor } from "@/lib/lessons/editor-schema";
import { blockSchema, emptyBlock, lessonSchema } from "@/lib/lessons/form-schema";
import { blockName, type Problem, type WorkingBlock, type WorkingLesson } from "@/lib/lessons/working";
import { canGrade, coachingSchema, COACHING_FIELDS, hasCoach, markingSchema, MARKING_FIELDS, mustGrade, newQuestion, questionOf, readParts, separateCopies, withParts, type TeacherParts } from "@/lib/lessons/teacher-parts";
import { addTerm, addTooltip, wordsNear, wordsPlace, type KnownWord, type StudiedWord, type Word } from "@/lib/lessons/words";
import type { OpenLesson } from "@/lib/lessons/working-store";

const WAIT = 1500;
const OFFLINE: SaveResult = { ok: false, message: "Your last changes are not saved yet. They are still on this page." };

const PLACEHOLDERS = {
  ...en.placeholders,
  default: "Write here, or press / to add something",
  section: "Section title",
  overview: "Overview: what this section covers, and how it fits the subject",
  heading: "Heading",
  listIntro: "The sentence above the list",
  note: "Something to notice",
  quote: "Quote",
};

const TURN_INTO = [
  { type: "paragraph", name: "Text", icon: Pilcrow },
  { type: "section", name: "Section", icon: SquareSplitVertical },
  { type: "overview", name: "Overview", icon: Info },
  { type: "heading", name: "Heading", icon: Heading },
  { type: "bulletListItem", name: "List", icon: List },
  { type: "numberedListItem", name: "Numbered list", icon: ListOrdered },
  { type: "quote", name: "Quote", icon: Quote },
  { type: "note", name: "Note", icon: Info },
];
/** Defines the selected word, before the section or as a tooltip. */
function DefineWordButton() {
  const editor = useBlockNoteEditor();
  const { defineWord } = useContext(CardContext);
  const Components = useComponentsContext()!;
  return <Components.FormattingToolbar.Button label="Define this word" mainTooltip="Define this word" icon={<WholeWord size={18} />} onClick={() => defineWord(editor.getSelectedText())}>Define</Components.FormattingToolbar.Button>;
}

const TextToolbar = () => (
  <FormattingToolbar>
    <BlockTypeSelect items={TURN_INTO as never} />
    <BasicTextStyleButton basicTextStyle="bold" />
    <BasicTextStyleButton basicTextStyle="italic" />
    <CreateLinkButton />
    <DefineWordButton />
  </FormattingToolbar>
);

type Details = Omit<WorkingLesson, "sections" | "textFormat">;
type Status = { kind: "clean" | "waiting" | "saving" | "saved" } | { kind: "error"; message: string; changedElsewhere?: boolean };

const watchTheme = (changed: () => void) => {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
};

/** Saves a moment after the writer stops, one save at a time, and never over someone else's changes. */
function useSaving(open: OpenLesson, read: () => WorkingLesson) {
  const [status, setStatus] = useState<Status>({ kind: open.revision === null ? "clean" : "saved" });
  const revision = useRef(open.revision);
  const lastSaved = useRef<string | null>(null);
  const running = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dirty = useRef(false);

  // What was opened, as the editor gives it back. Opening a lesson is not a change.
  useEffect(() => {
    lastSaved.current ??= JSON.stringify(read());
  }, [read]);

  /** True when everything on the page is saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (running.current) await running.current;
    const lesson = read();
    const text = JSON.stringify(lesson);
    if (text === lastSaved.current) {
      dirty.current = false;
      setStatus((now) => (now.kind === "waiting" ? { kind: revision.current === null ? "clean" : "saved" } : now));
      return true;
    }
    const save = async () => {
      setStatus({ kind: "saving" });
      const result = await saveWorkingAction({ lesson, revision: revision.current, baseVersion: open.baseVersion }).catch(() => OFFLINE);
      if (!result.ok) {
        setStatus({ kind: "error", message: result.message, changedElsewhere: result.changedElsewhere });
        return false;
      }
      revision.current = result.revision;
      lastSaved.current = text;
      dirty.current = false;
      setStatus({ kind: "saved" });
      return true;
    };
    running.current = save();
    const saved = await running.current;
    running.current = null;
    return saved;
  }, [open.baseVersion, read]);

  const changed = useCallback(() => {
    dirty.current = true;
    setStatus((now) => (now.kind === "error" ? now : { kind: "waiting" }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), WAIT);
  }, [flush]);

  useEffect(() => {
    const leaving = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    const hidden = () => {
      if (document.visibilityState === "hidden" && dirty.current) void flush();
    };
    window.addEventListener("beforeunload", leaving);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      document.removeEventListener("visibilitychange", hidden);
      if (dirty.current) void flush();
    };
  }, [flush]);

  return { status, changed, flush, revision };
}

/** Brings the list into view when it appears, because the button is always on screen and the list may not be. */
const showProblems = (element: HTMLElement | null) => element?.scrollIntoView({ block: "start" });

const STATUS_TEXT = { clean: "No changes yet", waiting: "Not saved yet…", saving: "Saving…", saved: "Saved. Only you can see it." };

function handlePaste(editor: Editor, event: ClipboardEvent, tell: (message: string) => void): boolean | undefined {
  const data = event.clipboardData;
  // Moving parts around inside the editor keeps everything.
  if (!data || data.types.includes("blocknote/html")) return undefined;
  const html = data.getData("text/html");
  if (html) {
    const tidy = tidyHtml(html);
    editor.pasteHTML(tidy.html);
    tell(tidy.leftOut.length > 0 ? `Pasted. Left out: ${tidy.leftOut.join(", ")}.` : "");
    return true;
  }
  if (data.files.length > 0) {
    tell("To add a picture, press Picture above and choose the file.");
    return true;
  }
  const text = data.getData("text/plain");
  if (!/^#{1,6}\s|\*\*\S/m.test(text)) return undefined;
  editor.pasteMarkdown(tidyMarkdown(text));
  return true;
}

type CardSheetProps = { block: WorkingBlock; choices: Choices; glossary: KnownWord[]; lessonId: string; parts: TeacherParts; onDone: (block: WorkingBlock, parts: TeacherParts) => void; onCancel: () => void };

function CardSheet({ block, choices, glossary, lessonId, parts: kept, onDone, onCancel }: CardSheetProps) {
  const [draft, setDraft] = useState<Record<string, unknown>>(block);
  const [parts, setParts] = useState(kept);
  // While a word is being chosen, "Done" would leave that choice out.
  const [choosing, setChoosing] = useState(false);
  // Ticking the box again brings the same question back.
  const [question] = useState(() => questionOf(block) ?? newQuestion(lessonId));
  const graded = questionOf(draft) !== null;
  const setGraded = (on: boolean) => {
    const { question: _question, ...rest } = draft;
    void _question;
    setDraft(on ? { ...rest, question } : rest);
  };
  const pattern = block.type === "teaching-pattern";
  const schema = blockSchema(block) ?? {};
  const value = pattern ? ((draft.props ?? {}) as Record<string, unknown>) : draft;
  const change = (next: Record<string, unknown>) => setDraft(pattern ? { ...draft, props: next } : next);
  return (
    <Sheet open onOpenChange={(open) => { if (!open) onCancel(); }}>
      {/* A slip outside the form must not throw away what was typed. */}
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl" onInteractOutside={(event) => event.preventDefault()}>
        <SheetHeader className="border-b border-border pr-16">
          <SheetTitle className="text-2xl">{blockName(block)}</SheetTitle>
          <SheetDescription>You can leave parts empty and finish them later.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
          {block.type === "table" ? <TableForm value={value} onChange={change} />
            : block.type === "video" ? <VideoForm schema={schema} value={value} onChange={change} />
            : block.pattern === "learn-the-words-first" ? <WordsForm schema={schema} value={value} onChange={change} glossary={glossary} onChoosing={setChoosing} />
            : <SchemaForm schema={schema} value={value} onChange={change} choices={choices} />}
          {canGrade(block) || hasCoach(block) ? (
            <div className="mt-8 space-y-6 border-t-2 border-foreground pt-6">
              <p className="text-muted-foreground">Students never see what you write below this line.</p>
              {canGrade(block) && !mustGrade(block) ? (
                <label className="flex min-h-11 items-center gap-3 font-semibold">
                  <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={graded} onChange={(event) => setGraded(event.target.checked)} />
                  A teacher grades this
                </label>
              ) : null}
              {graded ? (
                <section className="space-y-4">
                  <h3 className="font-heading text-xl font-medium">For the grader</h3>
                  <SchemaForm schema={markingSchema()} only={MARKING_FIELDS} value={parts.marking} onChange={(marking) => setParts({ ...parts, marking })} />
                </section>
              ) : null}
              {hasCoach(block) ? (
                <section className="space-y-4">
                  <h3 className="font-heading text-xl font-medium">For the Live Coach</h3>
                  <p className="text-muted-foreground">The person who listens gets this in an email. Fill in all three parts, or leave all three empty. If they are empty, the coach gets no help with the topic.</p>
                  <SchemaForm schema={coachingSchema()} only={COACHING_FIELDS} value={parts.coaching} onChange={(coaching) => setParts({ ...parts, coaching })} />
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
        {choosing ? null : (
          <SheetFooter className="flex-row border-t border-border">
            <Button onClick={() => onDone(draft as WorkingBlock, parts)}>Done</Button>
            <Button variant="outline" onClick={onCancel}>Cancel</Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

const DETAIL_FIELDS = ["summary", "objectives", "estimatedMinutes", "syllabusRefs", "vocabulary", "sources"];

export default function LessonEditor({ open, glossary }: { open: OpenLesson; glossary: KnownWord[] }) {
  const { sections, textFormat, ...rest } = open.lesson;
  const [details, setDetails] = useState<Details>(rest);
  const titleId = useId();
  const detailsPart = useRef<HTMLDetailsElement>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [notice, setNotice] = useState("");
  const [problems, setProblems] = useState<{ message: string; list: Problem[] } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [editing, setEditing] = useState<{ id: string; isNew: boolean } | null>(null);
  const [defining, setDefining] = useState<{ term: string; from: string; inLesson: Word[] } | null>(null);
  const theme = useSyncExternalStore(watchTheme, () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"), () => "light" as const);

  const editor: Editor = useCreateBlockNote({
    schema: editorSchema,
    initialContent: sections.length > 0 ? (lessonToEditor(open.lesson) as never) : [{ type: "section" }, { type: "overview" }, { type: "paragraph" }],
    dictionary: { ...en, placeholders: PLACEHOLDERS },
    pasteHandler: ({ event, editor: target, defaultPasteHandler }) => handlePaste(target as unknown as Editor, event, setNotice) ?? defaultPasteHandler(),
  });

  const latestDetails = useRef(details);
  const read = useCallback((): WorkingLesson => ({ ...latestDetails.current, ...editorToLesson(editor.document as unknown as EditorBlock[], textFormat) }), [editor, textFormat]);
  const { status, changed, flush, revision } = useSaving(open, read);

  const changeDetails = (change: Partial<Details> | Record<string, unknown>, replace = false) => {
    const next = (replace ? { ...change } : { ...details, ...change }) as Details;
    latestDetails.current = next;
    setDetails(next);
    changed();
  };

  const words = useMemo(() => details.vocabulary.map((word) => ({ id: String(word.id), term: String(word.term), definition: String(word.definition) })), [details.vocabulary]);
  const defineWord = useCallback((selected: string) => {
    const term = selected.trim().replace(/\s+/g, " ");
    if (!term || term.length > 80) return setNotice("Select one word or a short phrase to define it.");
    setNotice("");
    const from = editor.getTextCursorPosition().block.id;
    setDefining({ term, from, inLesson: wordsNear(read() as never, from) });
  }, [editor, read]);
  /** Puts the word where the writer chose. The rest of a studied word, such as its picture, is added in its form. */
  function addDefinition(word: StudiedWord, place: DefinePlace, from: string) {
    if (place === "tooltip") {
      changeDetails({ vocabulary: addTooltip(details.vocabulary, word) });
      setNotice(`“${word.term}” now has a tooltip in this lesson. You can change it under “About this lesson”.`);
      return setDefining(null);
    }
    const spot = wordsPlace(editor.document as never, from);
    const card = "card" in spot ? editor.getBlock(spot.card) : undefined;
    const empty = emptyBlock("teaching-pattern", "learn-the-words-first");
    const added = addTerm(card?.type === "card" ? cardData({ id: card.id, props: { data: card.props.data } }) : { ...empty, type: "teaching-pattern" }, word);
    if (!added) {
      setNotice("This section already has 12 words to learn. Remove one first.");
      return setDefining(null);
    }
    const { id: _id, ...data } = added;
    void _id;
    const props = { data: JSON.stringify(data) };
    if (card) editor.updateBlock(card.id, { type: "card", props });
    else if ("after" in spot) editor.insertBlocks([{ type: "card", props }], spot.after, "after");
    else if ("before" in spot) editor.insertBlocks([{ type: "card", props }], spot.before, "before");
    setNotice(`“${word.term}” is in “Learn the words first” for this section. Press Edit there to add a picture, a note or more examples.`);
    setDefining(null);
  }
  const openCard = useCallback((id: string) => {
    // A copy must have its own question before its answer is changed.
    const working = read();
    const separate = separateCopies(working);
    if (separate !== working) {
      const before = new Map(working.sections.flatMap((section) => section.blocks).map((block) => [block.id, block]));
      for (const block of separate.sections.flatMap((section) => section.blocks)) {
        if (JSON.stringify(block.question) === JSON.stringify(before.get(block.id)?.question)) continue;
        editor.updateBlock(block.id, { type: "card", props: { data: JSON.stringify({ ...cardData(editor.getBlock(block.id) as never), id: undefined, question: block.question }) } });
      }
      latestDetails.current = { ...latestDetails.current, private: separate.private };
      setDetails(latestDetails.current);
      changed();
    }
    setEditing({ id, isNew: false });
  }, [editor, read, changed]);
  const tools = useMemo(() => ({ words, defineWord, edit: openCard }), [words, defineWord, openCard]);
  const openNew = useCallback((id: string) => setEditing({ id, isNew: true }), []);
  const card = editing ? editor.getBlock(editing.id) : undefined;

  function goTo(blockId: string | null) {
    if (blockId === null || !editor.getBlock(blockId)) {
      setShowDetails(true);
      detailsPart.current?.scrollIntoView({ block: "start" });
      return;
    }
    document.querySelector(`.lesson-editor [data-id="${CSS.escape(blockId)}"]`)?.scrollIntoView({ block: "center" });
    if (editor.getBlock(blockId)?.type === "card") openCard(blockId);
    else {
      editor.setTextCursorPosition(blockId, "end");
      editor.focus();
    }
  }

  async function finish() {
    setFinishing(true);
    setProblems(null);
    if (await flush()) {
      if (revision.current === null) setProblems({ message: `Nothing has changed since version ${open.latestVersion}.`, list: [] });
      else {
        const result = await finishLessonAction({ subject: details.subject, id: details.id, revision: revision.current }).catch(() => ({ ok: false, message: "The lesson could not be checked. Please try again.", problems: undefined }) as const);
        if (result.ok) {
          // A full page load, so that no older copy of the lesson stays open in this window.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign(`/study/review/lessons/lesson/${details.subject}/${details.id}`);
          return;
        }
        setProblems({ message: result.message, list: result.problems ?? [] });
      }
    }
    setFinishing(false);
  }

  return (
    <CardContext.Provider value={tools}>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <label htmlFor={titleId} className="block text-sm font-semibold">Title</label>
          <Input id={titleId} className="font-heading text-2xl" maxLength={300} value={details.title} onChange={(event) => changeDetails({ title: event.target.value })} />
        </div>
        <details ref={detailsPart} className="border-y border-border" open={showDetails} onToggle={(event) => setShowDetails(event.currentTarget.open)}>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">About this lesson: summary, goals, tooltips and sources</summary>
          <div className="pt-2 pb-6 text-sm">
            <SchemaForm schema={lessonSchema()} only={DETAIL_FIELDS} value={details} onChange={(next) => changeDetails(next, true)} />
          </div>
        </details>

        <div className="sticky top-0 z-20 -mx-2 space-y-1 border-b border-border bg-background px-2 py-2">
          <div className="flex flex-wrap items-center gap-3">
            <p role="status" className="mr-auto text-sm text-muted-foreground">{status.kind === "error" ? "" : STATUS_TEXT[status.kind]}</p>
            <Button disabled={finishing || editing !== null || defining !== null} onClick={() => void finish()}>{finishing ? "Checking…" : "Check and save version"}</Button>
          </div>
          <InsertButtons editor={editor} lessonId={details.id} openNew={openNew} />
          {status.kind === "error" ? (
            <Alert tone="error" role="alert" title={status.message}>
              {status.changedElsewhere
                ? <><p>Copy anything you want to keep, then reload to see the other changes.</p><Button variant="outline" size="sm" className="mt-2" onClick={() => window.location.reload()}>Reload</Button></>
                : <Button variant="outline" size="sm" className="mt-1" onClick={() => void flush()}>Try again</Button>}
            </Alert>
          ) : null}
          <div role="status">{notice ? <Alert tone="info">{notice} <button type="button" className="font-semibold underline underline-offset-4" onClick={() => setNotice("")}>OK</button></Alert> : null}</div>
        </div>

        {problems ? (
          <div ref={showProblems} className="scroll-mt-44">
          <Alert tone="warning" role="alert" title={problems.message}>
            {problems.list.length > 0 ? (
              <>
                <p>Everything you wrote is kept. Fix these, then press the button again:</p>
                <ul className="list-disc pl-5">
                  {problems.list.map((problem, index) => <li key={index}><button type="button" className="min-h-8 text-left font-semibold underline underline-offset-4" onClick={() => goTo(problem.blockId)}>{problem.where}</button>: {problem.message}</li>)}
                </ul>
              </>
            ) : null}
          </Alert>
          </div>
        ) : null}

        <BlockNoteView className="lesson-editor" editor={editor} theme={theme} onChange={changed} slashMenu={false} formattingToolbar={false} filePanel={false} tableHandles={false} emojiPicker={false} comments={false} attributionTooltip={false}>
          <SlashMenu editor={editor} lessonId={details.id} openNew={openNew} />
          <FormattingToolbarController formattingToolbar={TextToolbar} />
        </BlockNoteView>
        {status.kind === "clean" ? null : (
          <DiscardButton
            copy={async () => {
              await flush();
              return { subject: details.subject, id: details.id, revision: revision.current ?? 0 };
            }}
            label={open.latestVersion === 0 ? "Delete this lesson" : "Undo all changes"}
            question={open.latestVersion === 0 ? "The whole lesson will be removed." : `Everything since version ${open.latestVersion} will be removed.`}
            after="/study/review/lessons"
          />
        )}
      </div>
      {defining ? <DefineWordSheet start={defining.term} inLesson={defining.inLesson} glossary={glossary} onDone={(word, place) => addDefinition(word, place, defining.from)} onCancel={() => setDefining(null)} /> : null}
      {editing && card?.type === "card" ? (
        <CardSheet
          key={editing.id}
          block={cardData({ id: card.id, props: { data: card.props.data } })}
          glossary={glossary}
          lessonId={details.id}
          parts={readParts(details.private, cardData({ id: card.id, props: { data: card.props.data } }))}
          choices={{ termIds: words.map((word) => ({ value: word.id, label: word.term })) }}
          onDone={(block, parts) => {
            const { id: _id, ...data } = block;
            void _id;
            const kept = withParts(details.private, { ...block, id: card.id }, parts);
            if (JSON.stringify(kept) !== JSON.stringify(details.private)) changeDetails({ private: kept });
            editor.updateBlock(card.id, { type: "card", props: { data: JSON.stringify(data) } });
            setEditing(null);
          }}
          onCancel={() => {
            if (editing.isNew) editor.removeBlocks([card.id]);
            setEditing(null);
          }}
        />
      ) : null}
    </CardContext.Provider>
  );
}
