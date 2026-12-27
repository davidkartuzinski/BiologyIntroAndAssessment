/**
 * What a student must do before a Teaching Pattern can be marked as done
 * (owner, 2026-12-27). To change a minimum, change it here: the messages under
 * the button follow. "Learn the words first" has its own (src/lib/lessons/sentences.ts).
 *
 * It asks for work, not for right answers, except where the pattern checks itself.
 * Pure, so the browser and the tests share it.
 */
import { checkSequence, sameLine } from "./logic.ts";
import { orderFrom, partsFrom } from "./responses.ts";
import type { TeachingPatternBlock } from "./schema.ts";

export const MINIMUM = {
  /** Repeat after me: how often each line is said or done. Typed lines have one box per time, and there are two. */
  repeats: 2,
  /** Talking heads. */
  runs: 2,
  runsWithLinesHidden: 1,
  /** Sentences in one box. */
  argument: 2,
  walkThrough: 2,
  explanation: 3,
  report: 2,
  judgement: 2,
};

/** Counts what looks like sentences: two words or more, ending in a full stop, "?", "!" or a new line. "0.1 mm" is not an end. */
export const countSentences = (text = "") => text.split(/[.!?]+(?=\s|$)|\n/).filter((part) => (part.match(/[\p{L}\p{N}]+/gu) ?? []).length >= 2).length;

const NUMBERS = ["no", "one", "two", "three", "four", "five"];
const count = (amount: number, noun: string) => `${NUMBERS[amount] ?? amount} ${noun}${amount === 1 ? "" : "s"}`;

/** What is still to do, one line each. Empty means that the pattern can be marked as done. */
export function stillToDo(block: TeachingPatternBlock, answers: Record<string, string>): string[] {
  const has = (key: string) => Boolean(answers[key]?.trim());
  const todo: string[] = [];
  const need = (met: boolean, message: string) => { if (!met) todo.push(message); };
  /** For a list of the same thing, with how far the student is. */
  const every = (keys: string[], message: string, met: (key: string) => boolean = has) => {
    const ready = keys.filter(met).length;
    need(ready === keys.length, keys.length > 1 ? `${message} (${ready} of ${keys.length})` : message);
  };
  const sentences = (key: string, amount: number, what: string) => need(countSentences(answers[key]) >= amount, `Write at least ${count(amount, "sentence")} ${what}`);

  switch (block.pattern) {
    case "repeat-after-me": {
      const { mode, lines } = block.props;
      const keys = lines.map((_, index) => `line-${index + 1}`);
      if (mode === "write") every(keys.flatMap((key) => [key, `${key}-again`]), "Type every line twice, exactly as it is written", (key) => sameLine(answers[key] ?? "", lines[Number(key.split("-")[1]) - 1].text));
      else every(keys, `${mode === "say" ? "Say every line" : "Do every action"} ${MINIMUM.repeats === 2 ? "twice" : `${MINIMUM.repeats} times`}`, (key) => Number(answers[key]) >= MINIMUM.repeats);
      break;
    }
    case "look-at-it-closely":
      every(block.props.properties.map((property) => property.id), "Write a note for every property");
      break;
    case "talking-heads":
      need(Number(answers.rehearsals ?? 0) >= MINIMUM.runs, `Finish ${count(MINIMUM.runs, "run")}`);
      need(Number(answers._hidden ?? 0) >= MINIMUM.runsWithLinesHidden, `Finish ${count(MINIMUM.runsWithLinesHidden, "run")} with your lines hidden`);
      break;
    case "prove-it-right-or-wrong":
      sentences("for", MINIMUM.argument, "that it is right");
      sentences("against", MINIMUM.argument, "that it is wrong");
      need(has("verdict"), "Choose which side convinced you");
      need(has("reason"), "Say what convinced you");
      break;
    case "compare-and-contrast":
      every(block.props.aspects.flatMap((_, index) => [`aspect-${index + 1}-a`, `aspect-${index + 1}-b`]), "Fill in every row for both");
      need(has("alike"), "Write one way they are alike");
      need(has("different"), "Write one way they are different");
      break;
    case "sequence-it": {
      const { steps, extraSteps } = block.props;
      const shown = steps.filter((step) => !step.missing).map((step) => step.id);
      const extra = extraSteps.map((step) => step.id);
      const now = orderFrom(answers.order ?? "", [...shown, ...extra], extra);
      const result = checkSequence(shown, extra, now.kept, now.removed);
      const right = answers.order !== undefined && result.orderRight && result.extrasLeftIn.length === 0 && result.wronglyRemoved.length === 0;
      // Before the check, this must not give away whether the order is right.
      if (!answers._checked) todo.push("Put the steps in order, then press “Check my order”");
      else need(right, "Correct the order, then check it again");
      if (shown.length < steps.length) need(has("missing"), "Say what is missing");
      break;
    }
    case "what-is-false":
      need(has("first"), "Say what you think is wrong with it");
      need(has("_opened") || has("example"), "Read what is true");
      every(["example", "example-2"], "Give two examples of your own");
      break;
    case "learn-the-words-first":
      break;
    case "a-walk-through":
      sentences("explanation", MINIMUM.walkThrough, "about the main steps");
      need(has("_opened"), "Press “Go deeper” and read the detail");
      break;
    case "explain-it-to-someone":
      sentences("explanation", MINIMUM.explanation, "in your explanation");
      every(block.props.mustCover.map((_, index) => `covered-${index + 1}`), "Explain every point, and tick it");
      break;
    case "perform-and-report":
      every(block.props.checklist.map((item) => item.id), "Ask your friend to mark everything on the list");
      sentences("report", MINIMUM.report, "in your report");
      break;
    case "concept-associations":
      if (!answers._checked) todo.push("Choose a group for each one, then press “Check my groups”");
      else every(block.props.items.map((item) => item.id), "Put each one in the right group, then check again", (key) => block.props.items.some((item) => item.id === key && item.groupId === answers[key]));
      break;
    case "make-a-problem":
      need(has("problem"), "Write your problem");
      need(has("solution"), "Write its full solution");
      break;
    case "good-judgement":
      block.props.scenarios.forEach((scenario, index) => {
        need(has(`scenario-${index + 1}-action`), `${scenario.title}: choose an action`);
        sentences(`scenario-${index + 1}-outcome`, MINIMUM.judgement, `about “${scenario.title}”`);
      });
      break;
    case "break-it-into-parts": {
      const parts = partsFrom(answers.parts);
      need(parts.length >= block.props.minimumParts && parts.every((part) => part.trim()), "Fill in every part");
      need(has("reason"), "Say why you chose this order");
      break;
    }
  }
  return todo;
}
