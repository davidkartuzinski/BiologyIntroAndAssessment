/** The guides in guides/ that staff can download and give to another AI. */
export const LESSON_GUIDES = ["lesson-instructions.md", "teachingpatterns.md"] as const;

/** How the people who run the site make a lesson, one file for each step, in order. */
export const LESSON_STEPS = [
  { file: "raw-lesson-material.md", title: "Raw Lesson Material", summary: "How the text is made: what David, Gemini and Claude each do, a checklist for the next chapter, how a finished chapter is reviewed, and where chapter 1 stands." },
] as const;

export const isLessonGuide = (name: string): boolean => [...LESSON_GUIDES, ...LESSON_STEPS.map((step) => step.file)].some((file) => file === name);
