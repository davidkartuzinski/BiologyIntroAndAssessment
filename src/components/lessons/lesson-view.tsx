import Link from "next/link";
import { ContentBlocks, type GlossaryLinker } from "@/components/content/blocks";
import { RichText } from "@/components/content/rich-text";
import { CoachGuidance } from "@/components/lessons/coach-guidance";
import { LessonArticle, LessonQuestion, LessonVideo, RealWorldExercise } from "@/components/lessons/lesson-blocks";
import { SavedBlock } from "@/components/lessons/saved-block";
import { SentFeedback } from "@/components/lessons/sent-answer";
import { WithContents } from "@/components/lessons/section-contents";
import { TeachingPattern } from "@/components/teaching-patterns";
import { CreditedImage } from "@/components/teaching-patterns/frame";
import { isEntryBlock } from "@/content/teaching-patterns/responses.ts";
import type { BlockSource } from "@/lib/content";
import type { LessonBlock, LessonFile, LessonPlanFile } from "@/lib/lessons/format";
import { sentencesKey } from "@/lib/lessons/sentences.ts";
import type { Grading } from "@/lib/lessons/sent";

function Objectives({ items }: { items: string[] }) {
  return (
    <section className="space-y-3">
      <h2 className="font-heading text-xl font-semibold text-foreground">You will be able to</h2>
      <ul className="max-w-[66ch] list-disc space-y-1.5 pl-6">{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>
  );
}

function TeacherOnly({ children }: { children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-warning-border bg-warning-surface p-6 text-warning-foreground">
      <h2 className="font-heading text-xl font-semibold">Only you see this</h2>
      {children}
    </section>
  );
}

type Source = LessonFile["sources"][number];

function SourceLine({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-semibold">{sources.length > 1 ? "Sources: " : "Source: "}</span>
      {sources.map((source, index) => (
        <span key={source.id}>
          {index > 0 ? "; " : ""}
          {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{source.title}<span className="sr-only"> (opens in a new tab)</span></a> : source.title}
          {[source.creator, source.where, source.licence].filter(Boolean).map((part) => `, ${part}`).join("")}
        </span>
      ))}
    </p>
  );
}

/** Given for a student, whose work is saved. Without it the activities are for practice only. */
type Saving = { lesson: { subject: string; id: string; version: number }; entries: Record<string, { answers: Record<string, string> }>; studentId: string; grading?: Grading; coachPanels?: Record<string, React.ReactNode> };

/** How the text of this lesson is drawn: with its bold and links, and with dictionary tooltips. */
type Drawing = { formatted: boolean; linker?: GlossaryLinker };

function LessonText({ text, formatted, linker }: Drawing & { text: string }) {
  const words = (part: string) => (linker ? linker.render(part) : part);
  return formatted ? <RichText text={text} words={words} /> : words(text);
}

function blockContent(block: LessonBlock, source: BlockSource, drawing: Drawing, saving?: Saving) {
  if (saving && isEntryBlock(block)) {
    const { grading } = saving;
    const sent = grading?.sent[block.id];
    return (
      <>
        <SavedBlock
          block={block}
          lesson={saving.lesson}
          initial={saving.entries[block.id]?.answers}
          grading={block.question && grading ? { mayGrade: grading.mayGrade, sent: sent ? { answers: sent.answers, sentAt: sent.sentAt, current: sent.current, graded: sent.feedback?.onNewest ?? false } : null } : undefined}
        />
        {sent?.feedback ? <SentFeedback block={block} feedback={sent.feedback} /> : null}
        {saving.coachPanels?.[block.id]}
      </>
    );
  }
  switch (block.type) {
    case "video":
      return <LessonVideo {...block} />;
    case "article":
      return <LessonArticle {...block} />;
    case "image":
      return <CreditedImage image={block.image} caption={block.caption ? <LessonText text={block.caption} {...drawing} /> : undefined} />;
    case "real-world-exercise":
      return <RealWorldExercise {...block} />;
    case "question":
      return <LessonQuestion {...block} />;
    case "teaching-pattern":
      return <TeachingPattern block={block} sentencesKey={saving ? sentencesKey(saving.studentId, saving.lesson, block.id) : undefined} />;
    default:
      return <ContentBlocks blocks={[{ ...block, citations: [] }]} unit={source} {...drawing} />;
  }
}

function LessonBlockView({ block, source, sources, drawing, saving }: { block: LessonBlock; source: BlockSource; sources: Source[]; drawing: Drawing; saving?: Saving }) {
  // ContentBlocks already gives text blocks their link target.
  const isText = !["video", "article", "image", "real-world-exercise", "question", "teaching-pattern"].includes(block.type);
  const used = "sourceIds" in block ? sources.filter((candidate) => block.sourceIds.includes(candidate.id)) : [];
  return (
    <div id={isText ? undefined : block.id} className="scroll-mt-20 space-y-2">
      {blockContent(block, source, drawing, saving)}
      <SourceLine sources={used} />
    </div>
  );
}

/**
 * A lesson as the student sees it. "lesson" has no private part, so answers and
 * notes cannot reach a student by accident. A draft page passes them as "teacher".
 */
export function LessonView({ lesson: shown, teacher = { marking: [] }, entries, studentId, grading, coachPanels, linkers }: { /** One for each section, because a word can have another meaning later on. */ linkers?: GlossaryLinker[]; studentId: string; lesson: Omit<LessonFile, "private">; teacher?: LessonFile["private"]; entries?: Saving["entries"]; grading?: Grading; coachPanels?: Saving["coachPanels"] }) {
  const lesson: LessonFile = { ...shown, private: teacher };
  const formatted = lesson.textFormat === "markdown";
  const saving = entries ? { lesson: { subject: lesson.subject, id: lesson.id, version: lesson.version }, entries, studentId, grading, coachPanels } : undefined;
  const newWords = lesson.sections.some((section) => section.blocks.some((block) => block.type === "teaching-pattern" && block.pattern === "learn-the-words-first"));
  const graded = lesson.sections.some((section) => section.blocks.some((block) => "question" in block && block.question));
  const source: BlockSource = {
    vocabulary: lesson.vocabulary.map((term) => ({ ...term, aliases: [], introducedIn: lesson.id, linkInText: true, definedInline: false })),
    resources: [],
    practicals: [],
  };
  const { teacherNotes, marking, coaching = [] } = lesson.private;
  return (
    <>
      <WithContents items={lesson.sections.map((section) => ({ id: section.id, text: section.title }))}>
        <Objectives items={lesson.objectives} />
        {saving ? <p className="text-sm text-muted-foreground">What you write in this lesson is saved as you go. {graded ? "Your teacher gets an answer only when you press “Send for grading”." : "It isn’t sent to anyone."}{newWords ? " Your sentences for new words are only for you: they stay in this browser, and are erased when you mark the words done." : ""}</p> : null}
      </WithContents>
      {lesson.sections.map((section, index) => {
        const drawing: Drawing = { formatted, linker: linkers?.[index] };
        return (
        <section key={section.id} id={section.id} className="scroll-mt-20 space-y-6 pt-4">
          <h2 className="font-heading text-3xl font-medium tracking-tight text-foreground">{section.title}</h2>
          <div className="space-y-3">
            <h3 className="font-heading text-2xl font-medium text-foreground">Overview</h3>
            {section.overview.map((paragraph, line) => <p key={line} className="max-w-[66ch] font-serif leading-relaxed"><LessonText text={paragraph} {...drawing} /></p>)}
          </div>
          {section.blocks.map((block) => <LessonBlockView key={block.id} block={block} source={source} sources={lesson.sources} drawing={drawing} saving={saving} />)}
        </section>
        );
      })}
      {teacherNotes || marking.length > 0 || coaching.length > 0 ? (
        <TeacherOnly>
          {teacherNotes ? <p className="whitespace-pre-line">{teacherNotes}</p> : null}
          {marking.map((entry) => (
            <div key={entry.questionId} className="space-y-2 border-t border-warning-border pt-4">
              <p className="font-semibold">Answer for the grader: {entry.questionId}, version {entry.questionVersion}</p>
              <p className="whitespace-pre-line">{entry.modelAnswer}</p>
              <p className="font-semibold">Key points</p>
              <ul className="list-disc pl-6">{entry.keyPoints.map((point) => <li key={point}>{point}</li>)}</ul>
              {entry.misconceptions.length > 0 ? (
                <>
                  <p className="font-semibold">Common mistakes</p>
                  <ul className="list-disc pl-6">{entry.misconceptions.map((point) => <li key={point}>{point}</li>)}</ul>
                </>
              ) : null}
            </div>
          ))}
          {coaching.map((entry) => <CoachGuidance key={entry.blockId} entry={entry} />)}
        </TeacherOnly>
      ) : null}
    </>
  );
}

export function LessonPlanView({ plan }: { plan: LessonPlanFile }) {
  const lessonHref = `/study/review/lessons/lesson/${plan.subject}/${plan.lessonId}`;
  const total = plan.steps.reduce((sum, step) => sum + step.minutes, 0);
  return (
    <>
      <p>
        For the lesson <Link href={lessonHref} className="font-semibold text-primary underline underline-offset-4">{plan.lessonId}</Link>, {total} minutes in all.
      </p>
      <Objectives items={plan.objectives} />
      <ol className="divide-y divide-border">
        {plan.steps.map((step) => (
          <li key={step.id} className="grid gap-2 py-5 sm:grid-cols-[7rem_1fr]">
            <p className="font-semibold tabular-nums text-muted-foreground">{step.minutes} min</p>
            <div className="space-y-2">
              <h2 className="font-heading text-xl font-semibold text-foreground">{step.title}</h2>
              <p className="max-w-[66ch] whitespace-pre-line">{step.whatHappens}</p>
              {step.materials.length > 0 ? <p className="text-sm text-muted-foreground">You need: {step.materials.join(", ")}</p> : null}
              {step.blockId ? <Link href={`${lessonHref}#${step.blockId}`} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Open this part of the lesson</Link> : null}
            </div>
          </li>
        ))}
      </ol>
      {plan.private.teacherNotes ? <TeacherOnly><p className="whitespace-pre-line">{plan.private.teacherNotes}</p></TeacherOnly> : null}
    </>
  );
}
