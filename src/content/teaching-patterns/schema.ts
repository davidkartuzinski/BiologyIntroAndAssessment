/**
 * Teaching Patterns (from Ellee, ellee.org): the props each pattern accepts.
 *
 * This file is the single source of truth. The React components take their prop
 * types from it, the lesson API validates against it, and teachingpatterns.md
 * is generated from it (npm run lessons:guides).
 *
 * Props are plain JSON and reach the learner's browser. Never add a field for
 * a graded answer key here: those go in the lesson's "private" part.
 *
 * Pure, with relative .ts imports, so tests and scripts run it with plain node.
 */
import { z } from "zod";

const slug = z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "IDs use lowercase words joined by hyphens");
const line = z.string().trim().min(1, "must not be empty").max(300);
const text = z.string().trim().min(1, "must not be empty").max(2000);

function uniqueIds(context: z.RefinementCtx, items: { id: string }[], path: string) {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) context.addIssue({ code: "custom", path: [path, index, "id"], message: `Duplicate ID "${item.id}"` });
    seen.add(item.id);
  });
}

export const httpsUrl = z.url().max(1000).refine((value) => value.startsWith("https://"), "Links must use https");

export const imageSchema = z.strictObject({
  url: httpsUrl.describe("Direct https link to an image you have checked exists."),
  alt: line.describe("What the image shows, for someone who cannot see it."),
  credit: z.strictObject({ title: line, author: line.optional(), sourceUrl: httpsUrl.describe("The page the image comes from."), licence: line.describe("Such as CC BY 4.0 or Public domain.") }),
});

export const repeatAfterMeProps = z.strictObject({
  instruction: line.optional().describe("What to do. A sensible default is shown when left out."),
  mode: z.enum(["say", "write", "do"]).describe("say = repeat aloud, write = type the line exactly (checked), do = copy an action."),
  lines: z.array(z.strictObject({ text: line.describe("The line or action to copy."), note: line.optional().describe("Extra help, such as a pronunciation.") })).min(1).max(20),
});

export const lookAtItCloselyProps = z.strictObject({
  object: line.describe("The object, specimen or tool to observe."),
  instruction: text.optional().describe("How to observe it."),
  image: imageSchema.optional().describe("A picture, when the learner will not have the object."),
  properties: z
    .array(z.strictObject({ id: slug, label: line.describe("The property, e.g. Colour."), prompt: line.optional().describe("A question that guides the observation.") }))
    .min(2)
    .max(10)
    .describe("Properties to record. Each gets its own answer box."),
}).superRefine((value, context) => uniqueIds(context, value.properties, "properties"));

export const talkingHeadsProps = z.strictObject({
  scenario: text.describe("The real-life situation."),
  learnerRole: line.describe("The speaker the learner plays. Must match a speaker in turns."),
  turns: z.array(z.strictObject({ speaker: line, line: text })).min(2).max(24).describe("The script, in order."),
}).superRefine((value, context) => {
  if (!value.turns.some((turn) => turn.speaker === value.learnerRole)) {
    context.addIssue({ code: "custom", path: ["learnerRole"], message: `No turn has the speaker "${value.learnerRole}"` });
  }
});

export const proveItRightOrWrongProps = z.strictObject({
  claim: text.describe("The surprising statement to argue about."),
  background: text.optional().describe("Facts the learner may use. Do not say whether the claim is true."),
  forPrompt: line.optional().describe("Label for the 'it is right' box."),
  againstPrompt: line.optional().describe("Label for the 'it is wrong' box."),
});

export const compareAndContrastProps = z.strictObject({
  itemA: line,
  itemB: line,
  aspects: z.array(line).min(1).max(8).refine((items) => new Set(items).size === items.length, "Aspects must be different").describe("What to compare, e.g. Energy needed. Each becomes a row."),
  instruction: text.optional(),
});

export const sequenceItProps = z.strictObject({
  goal: line.describe("What the procedure achieves."),
  steps: z
    .array(z.strictObject({ id: slug, text: line, missing: z.boolean().default(false).describe("true = leave this step out and ask the learner what is missing.") }))
    .min(3)
    .max(12)
    .describe("Every step in the CORRECT order. The learner sees them shuffled."),
  extraSteps: z.array(z.strictObject({ id: slug, text: line, why: line.describe("Why it does not belong, shown after checking.") })).max(4).default([]).describe("Steps that do not belong."),
}).superRefine((value, context) => {
  uniqueIds(context, [...value.steps, ...value.extraSteps], "steps");
  if (value.steps.filter((step) => !step.missing).length < 2) context.addIssue({ code: "custom", path: ["steps"], message: "At least 2 steps must not be missing" });
});

export const whatIsFalseProps = z.strictObject({
  misconception: text.describe("The common wrong idea, as people say it."),
  truth: text.describe("The correct idea."),
  evidence: z.array(text).min(1).max(6).describe("Why we know the correct idea is right."),
  examples: z.array(text).min(1).max(6),
  learnerPrompt: line.optional().describe("Asks the learner for their own examples."),
});

const exampleSentences = z.array(line).max(5).optional().describe("Sentences that use the word with this meaning.");

export const learnTheWordsFirstProps = z.strictObject({
  terms: z
    .array(
      z.strictObject({
        id: slug,
        term: line,
        definition: text.describe("The meaning that applies in this section."),
        examples: exampleSentences,
        note: text.optional().describe("Anything else worth knowing about the word, such as its plural or a common mix-up."),
        image: imageSchema.optional().describe("A picture of what the word means."),
        origin: line.optional().describe("Where the word comes from, such as: From the Greek for spider."),
        explainedBelow: z.boolean().optional().describe("true = say that the section below explains this word more fully. Only when it does."),
        otherMeanings: z
          .array(z.strictObject({ id: slug, definition: text, examples: exampleSentences }))
          .max(8)
          .optional()
          .describe("Other meanings of the same word that are worth knowing. The learner is told that they do not apply here."),
      }).superRefine((value, context) => uniqueIds(context, value.otherMeanings ?? [], "otherMeanings")),
    )
    .min(1)
    .max(12)
    .describe("The words this section studies. The learner writes at least two sentences for each word, and more if they like. The site asks for this, so instruction need not. They are never saved or graded."),
  instruction: text.optional(),
}).superRefine((value, context) => uniqueIds(context, value.terms, "terms"));

export const aWalkThroughProps = z.strictObject({
  topic: line,
  steps: z.array(z.strictObject({ title: line, overview: line.describe("One short sentence, shown first."), detail: text.describe("The deeper explanation, shown after the learner has explained it.") })).min(2).max(10),
  explainPrompt: line.optional().describe("Asks the learner to explain the overview in their own words."),
});

export const explainItToSomeoneProps = z.strictObject({
  topic: line,
  audience: line.describe("Who the learner explains it to, e.g. a younger cousin who has not studied it."),
  mustCover: z.array(line).min(1).max(8).describe("A checklist the learner ticks. Name the ideas, do not give the answers."),
  avoidWords: z.array(line).max(8).default([]).describe("Technical words to explain without using."),
});

export const performAndReportProps = z.strictObject({
  skill: line.describe("The skill to demonstrate to a friend."),
  steps: z.array(line).max(12).default([]).describe("Reminders for the learner."),
  checklist: z.array(z.strictObject({ id: slug, criterion: line })).min(1).max(12).describe("What the friend looks for and marks."),
  safety: z.array(line).min(1).max(8).describe("Hazards and supervision. If there are none, say so."),
  reportPrompt: line.optional(),
}).superRefine((value, context) => uniqueIds(context, value.checklist, "checklist"));

export const conceptAssociationsProps = z.strictObject({
  instruction: line.optional(),
  groups: z.array(z.strictObject({ id: slug, label: line })).min(2).max(6),
  items: z.array(z.strictObject({ id: slug, text: line, groupId: slug.describe("ID of the correct group."), why: line.optional().describe("Shown after checking.") })).min(2).max(20),
}).superRefine((value, context) => {
  uniqueIds(context, value.groups, "groups");
  uniqueIds(context, value.items, "items");
  value.items.forEach((item, index) => {
    if (!value.groups.some((group) => group.id === item.groupId)) context.addIssue({ code: "custom", path: ["items", index, "groupId"], message: `Unknown group "${item.groupId}"` });
  });
});

export const makeAProblemProps = z.strictObject({
  topic: line,
  requirements: z.array(line).min(1).max(6).describe("What the learner's problem must include."),
  example: text.optional().describe("An example problem, without its solution."),
});

export const goodJudgementProps = z.strictObject({
  scenarios: z
    .array(z.strictObject({ title: line, description: text, actions: z.array(z.strictObject({ id: slug, text: line })).min(2).max(5) }).superRefine((value, context) => uniqueIds(context, value.actions, "actions")))
    .length(2)
    .describe("Exactly two situations. Every action should be believable."),
  outcomePrompt: line.optional().describe("Asks what would happen next."),
});

export const breakItIntoPartsProps = z.strictObject({
  task: text.describe("The complex task or problem."),
  hint: text.optional(),
  minimumParts: z.number().int().min(2).max(8).default(3).describe("How many parts to start with."),
});

type PatternEntry = {
  name: string;
  component: string;
  summary: string;
  useWhen: string;
  /** Self-checking patterns hold their answers in props, so they cannot be graded work. Sentences for new words are never graded either. */
  canBeGraded: boolean;
  /** Someone the learner knows takes part, so the lesson can carry guidance for them in private.coaching. */
  hasLiveCoach?: true;
  version: number;
  props: z.ZodType;
  example: unknown;
};

export const TEACHING_PATTERNS = {
  "repeat-after-me": {
    name: "Repeat after me",
    component: "RepeatAfterMe",
    summary: "The learner copies words, notes or actions exactly, one line at a time.",
    useWhen: "Something must be exact: a definition, a spelling, a formula or a hand movement.",
    canBeGraded: false,
    version: 1,
    props: repeatAfterMeProps,
    example: { mode: "write", lines: [{ text: "Diffusion is the net movement of particles from a higher to a lower concentration.", note: "'Net' means overall." }] },
  },
  "look-at-it-closely": {
    name: "Look at it closely",
    component: "LookAtItClosely",
    summary: "The learner observes an object or tool and records its properties.",
    useWhen: "Close observation comes before explanation, such as a specimen or lab equipment.",
    canBeGraded: true,
    version: 1,
    props: lookAtItCloselyProps,
    example: { object: "A leaf from a garden plant", instruction: "Hold the leaf up to the light, then look at both sides.", properties: [{ id: "colour", label: "Colour", prompt: "Is one side darker?" }, { id: "veins", label: "Veins", prompt: "What pattern do they make?" }, { id: "feel", label: "Feel" }] },
  },
  "talking-heads": {
    name: "Talking heads",
    component: "TalkingHeads",
    summary: "The learner rehearses a scripted real-life conversation until the replies come naturally.",
    useWhen: "The learner needs to handle a conversation, such as explaining a result or asking for help.",
    canBeGraded: false,
    version: 1,
    props: talkingHeadsProps,
    example: { scenario: "A friend asks about your seed experiment.", learnerRole: "You", turns: [{ speaker: "Friend", line: "Why did you use two dishes?" }, { speaker: "You", line: "One is a control, so I can compare them." }, { speaker: "Friend", line: "What did you change?" }, { speaker: "You", line: "Only the amount of water. Everything else stayed the same." }] },
  },
  "prove-it-right-or-wrong": {
    name: "Prove it right or wrong",
    component: "ProveItRightOrWrong",
    summary: "The learner argues for and against a surprising statement, then decides.",
    useWhen: "A fact is surprising and the learner should weigh evidence instead of accepting it.",
    canBeGraded: true,
    version: 1,
    props: proveItRightOrWrongProps,
    example: { claim: "Plants respire all day and all night.", background: "Respiration releases energy from glucose. Photosynthesis needs light." },
  },
  "compare-and-contrast": {
    name: "Compare and contrast",
    component: "CompareAndContrast",
    summary: "The learner describes how two things are alike and how they differ.",
    useWhen: "Two ideas are easily confused.",
    canBeGraded: true,
    version: 1,
    props: compareAndContrastProps,
    example: { itemA: "Diffusion", itemB: "Active transport", aspects: ["Direction of movement", "Energy needed"] },
  },
  "sequence-it": {
    name: "Sequence it",
    component: "SequenceIt",
    summary: "The learner puts steps in order, removes any that do not belong and spots what is missing.",
    useWhen: "Order matters, such as a method, a life cycle or a calculation.",
    canBeGraded: false,
    version: 1,
    props: sequenceItProps,
    example: {
      goal: "Test a leaf for starch",
      steps: [{ id: "boil-water", text: "Put the leaf in boiling water." }, { id: "ethanol", text: "Put the leaf in hot ethanol, using a water bath and no flame." }, { id: "rinse", text: "Rinse the leaf in water.", missing: true }, { id: "iodine", text: "Add iodine solution." }, { id: "observe", text: "Look for a blue-black colour." }],
      extraSteps: [{ id: "benedicts", text: "Add Benedict's solution.", why: "Benedict's solution tests for reducing sugars, not starch." }],
    },
  },
  "what-is-false": {
    name: "What is false",
    component: "WhatIsFalse",
    summary: "The learner meets a common wrong idea, sees the evidence against it and adds examples.",
    useWhen: "Many learners arrive with the same misconception.",
    canBeGraded: true,
    version: 1,
    props: whatIsFalseProps,
    example: { misconception: "Breathing and respiration are the same thing.", truth: "Breathing moves air in and out of the lungs. Respiration is a chemical reaction in cells that releases energy.", evidence: ["Plants have no lungs, but their cells respire."], examples: ["Muscle cells respire faster when you run."], learnerPrompt: "Give your own example of respiration." },
  },
  "learn-the-words-first": {
    name: "Learn the words first",
    component: "LearnTheWordsFirst",
    summary: "The learner meets the key words, with the meaning that applies, and uses each in at least two sentences of their own.",
    useWhen: "Before a section that studies new words. A word that is only mentioned belongs in vocabulary, which gives it a tooltip.",
    canBeGraded: false,
    version: 1,
    props: learnTheWordsFirstProps,
    example: {
      terms: [
        {
          id: "root",
          term: "Root",
          definition: "The part of a plant, usually underground, that holds it in place and takes in water.",
          examples: ["The roots of the mango tree spread wide under the soil."],
          explainedBelow: true,
          otherMeanings: [{ id: "root-origin", definition: "Where something begins.", examples: ["Let's get to the root of the problem."] }],
        },
        { id: "root-hair", term: "Root hair", definition: "A tiny thread on a root that takes in water from the soil." },
      ],
    },
  },
  "a-walk-through": {
    name: "A walk through",
    component: "AWalkThrough",
    summary: "The learner sees the main steps, explains them in their own words, then goes deeper.",
    useWhen: "A process is long and the learner needs the outline before the detail.",
    canBeGraded: true,
    version: 1,
    props: aWalkThroughProps,
    example: { topic: "How oxygen reaches a muscle", steps: [{ title: "Lungs", overview: "Oxygen passes into the blood.", detail: "It diffuses through the thin walls of the alveoli into capillaries." }, { title: "Heart", overview: "The heart pumps the blood around the body.", detail: "The left side of the heart pumps oxygenated blood through the aorta." }, { title: "Muscle", overview: "Oxygen passes into the muscle cells.", detail: "It diffuses from the capillaries, because the cells keep using oxygen up." }] },
  },
  "explain-it-to-someone": {
    name: "Explain it to someone",
    component: "ExplainItToSomeone",
    summary: "The learner explains a topic to someone who has not met it.",
    useWhen: "Checking real understanding after teaching.",
    canBeGraded: true,
    hasLiveCoach: true,
    version: 1,
    props: explainItToSomeoneProps,
    example: { topic: "Why plants need light", audience: "A seven-year-old", mustCover: ["Where plants get their food", "What the light is for"], avoidWords: ["photosynthesis", "chlorophyll"] },
  },
  "perform-and-report": {
    name: "Perform and report",
    component: "PerformAndReport",
    summary: "The learner shows a skill to a friend, who marks it against a checklist.",
    useWhen: "The goal is a practical skill, not an explanation.",
    canBeGraded: true,
    hasLiveCoach: true,
    version: 1,
    props: performAndReportProps,
    example: { skill: "Measure your resting pulse", steps: ["Sit still for two minutes.", "Find the pulse in your wrist."], checklist: [{ id: "still", criterion: "Rested before measuring" }, { id: "timed", criterion: "Counted for a full 60 seconds" }], safety: ["No special hazards. Press gently on the wrist."] },
  },
  "concept-associations": {
    name: "Concept associations",
    component: "ConceptAssociations",
    summary: "The learner sorts items into the groups they belong to.",
    useWhen: "Teaching categories or classification.",
    canBeGraded: false,
    version: 1,
    props: conceptAssociationsProps,
    example: { groups: [{ id: "vertebrate", label: "Vertebrates" }, { id: "invertebrate", label: "Invertebrates" }], items: [{ id: "frog", text: "Frog", groupId: "vertebrate" }, { id: "spider", text: "Spider", groupId: "invertebrate", why: "Spiders have no backbone." }, { id: "bat", text: "Bat", groupId: "vertebrate", why: "Bats are mammals." }] },
  },
  "make-a-problem": {
    name: "Make a problem",
    component: "MakeAProblem",
    summary: "The learner writes a problem in the subject, then solves it.",
    useWhen: "The learner can solve standard problems and is ready to see how they are built.",
    canBeGraded: true,
    version: 1,
    props: makeAProblemProps,
    example: { topic: "Magnification", requirements: ["Give an image size and an actual size", "Use two different units"], example: "A cell is drawn 40 mm wide. Its actual width is 0.1 mm. What is the magnification?" },
  },
  "good-judgement": {
    name: "Good judgement",
    component: "GoodJudgement",
    summary: "The learner weighs two complex situations, picks the best action in each and predicts what happens.",
    useWhen: "There is no single easy answer, such as ethics, safety or experimental design.",
    canBeGraded: true,
    version: 1,
    props: goodJudgementProps,
    example: {
      scenarios: [
        { title: "The unexpected result", description: "One of your five readings is far from the others.", actions: [{ id: "delete", text: "Delete it." }, { id: "repeat", text: "Record it and repeat the reading." }] },
        { title: "The short deadline", description: "You have time for ten seeds in one dish, or five in each of two dishes.", actions: [{ id: "one-dish", text: "Use one dish of ten." }, { id: "two-dishes", text: "Use two dishes of five." }] },
      ],
    },
  },
  "break-it-into-parts": {
    name: "Break it into parts",
    component: "BreakItIntoParts",
    summary: "The learner splits a complex task into parts and decides the order to tackle them.",
    useWhen: "A task feels too big to start.",
    canBeGraded: true,
    version: 1,
    props: breakItIntoPartsProps,
    example: { task: "Plan an investigation into how temperature affects how fast yeast respires.", hint: "Think about what you change, what you measure and what you keep the same.", minimumParts: 3 },
  },
} as const satisfies Record<string, PatternEntry>;

export type PatternSlug = keyof typeof TEACHING_PATTERNS;
export type PatternProps<S extends PatternSlug> = z.infer<(typeof TEACHING_PATTERNS)[S]["props"]>;
export const PATTERN_SLUGS = Object.keys(TEACHING_PATTERNS) as [PatternSlug, ...PatternSlug[]];

export const hasLiveCoach = (slug: PatternSlug): boolean => "hasLiveCoach" in TEACHING_PATTERNS[slug];

/** Marks a pattern as graded work. Answers will be saved against this ID, so never reuse or rename it. */
export const patternQuestionSchema = z.strictObject({ id: slug, version: z.number().int().positive() });

const patternBlock = <S extends PatternSlug, P extends z.ZodType>(pattern: S, props: P) =>
  z.strictObject({
    id: slug,
    type: z.literal("teaching-pattern"),
    pattern: z.literal(pattern),
    patternVersion: z.literal(1).default(1),
    /** Present only when a teacher will grade the answer. */
    question: patternQuestionSchema.optional(),
    props,
  });

/** One entry per pattern, so an error points at the exact prop. */
export const teachingPatternBlockSchema = z
  .discriminatedUnion("pattern", [
    patternBlock("repeat-after-me", repeatAfterMeProps),
    patternBlock("look-at-it-closely", lookAtItCloselyProps),
    patternBlock("talking-heads", talkingHeadsProps),
    patternBlock("prove-it-right-or-wrong", proveItRightOrWrongProps),
    patternBlock("compare-and-contrast", compareAndContrastProps),
    patternBlock("sequence-it", sequenceItProps),
    patternBlock("what-is-false", whatIsFalseProps),
    patternBlock("learn-the-words-first", learnTheWordsFirstProps),
    patternBlock("a-walk-through", aWalkThroughProps),
    patternBlock("explain-it-to-someone", explainItToSomeoneProps),
    patternBlock("perform-and-report", performAndReportProps),
    patternBlock("concept-associations", conceptAssociationsProps),
    patternBlock("make-a-problem", makeAProblemProps),
    patternBlock("good-judgement", goodJudgementProps),
    patternBlock("break-it-into-parts", breakItIntoPartsProps),
  ])
  .superRefine((block, context) => {
    if (block.question && !TEACHING_PATTERNS[block.pattern].canBeGraded) {
      context.addIssue({ code: "custom", path: ["question"], message: `"${block.pattern}" is for practice, so it cannot be graded. Remove "question".` });
    }
  });

export type TeachingPatternBlock = z.infer<typeof teachingPatternBlockSchema>;
