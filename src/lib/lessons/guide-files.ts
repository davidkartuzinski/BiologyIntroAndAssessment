/** The guides in guides/ that staff can download and give to another AI. */
export const LESSON_GUIDES = ["lesson-instructions.md", "teachingpatterns.md"] as const;

export const isLessonGuide = (name: string): boolean => (LESSON_GUIDES as readonly string[]).includes(name);
