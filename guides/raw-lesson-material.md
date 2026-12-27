# Step 1: Raw Lesson Material

How the text of a lesson is made, from an empty page to a lesson saved on the site. It is written for someone who has never done it, or who has been away for a month.

Last updated 27 December 2026, after sections 1 to 9 of Biology, chapter 1.

## The short version

1. **David** gives Gemini the books and a prompt.
2. **Gemini** writes one section of a chapter.
3. **David** pastes Gemini's text into the Claude project chat.
4. **Claude** checks and corrects it, and turns it into lesson files. Claude also writes the prompt for the next section.
5. **David** loads the files on the Lesson Drafts page and reads them through.

Repeat until the chapter is finished. The result is complete text with questions and answers. Checked definitions, pictures and videos come in later steps.

**One rule prevents most mix-ups:** what goes into the site always comes from Claude. Gemini's text never goes straight into the site.

## Where everything is

| What | Where |
| --- | --- |
| The site | [LaurenStudies.com](https://www.laurenstudies.com), one teaching site built on Ellee, David's learning system |
| Unfinished and saved lessons | [Lesson Drafts](https://www.laurenstudies.com/study/review/lessons), in the menu under "Whole site". You must be signed in as Administrator. |
| Claude | The project "Lauren Studies" on claude.ai. Its main chat is where Gemini's text is pasted. |
| Lesson files and notes | That project's Library, in the folder `biology`, with one folder for each section |
| The full prompts for Gemini | The same folder, in `gemini-prompts.md` |
| Gemini | One Gemini chat for each chapter, with the books attached to it |

## Words used in this guide

- **Chapter:** one topic of the syllabus. Biology has 21.
- **Section:** one part of a chapter, written by Gemini in one go. Chapter 1 has ten.
- **Lesson:** what the student opens on the site. A section becomes two to four lessons, so that each is short enough to study.
- **Part A and Part B:** Gemini's two halves of a section. Part A is for the student. Part B is for the teacher, with the answers.
- **Lesson file:** a file ending in `.json` that the site can load. You never need to edit it by hand.
- **Teaching Pattern:** a ready-made activity from Ellee, such as "Learn the words first" or "Explain it to someone".
- **Draft and published:** a saved lesson is a draft that students can't see. They see it only after you press **Publish**.

## Who did what

### What David provided

- The goal: a full Biology course for Cambridge IGCSE Biology, 2026 to 2028, that teaches the subject and not only the test.
- The list of 21 topics, in syllabus order.
- The source material, attached to the Gemini chat: textbook, workbook, exam questions, a free university textbook and the official syllabus.
- The decisions that shaped the text:
  - Assume the student knows nothing yet.
  - Go into real depth.
  - Bring ideas back many times, because repetition brings certainty.
  - Never shorten the material to meet a date.

### What David did

- Pasted each prompt into Gemini, and "continue" when Gemini stopped halfway.
- Pasted Gemini's answers into the Claude project chat.
- Noticed that the first version of section 1 was far too thin, and sent it back.
- Loaded the lesson files on the Lesson Drafts page.

### What Gemini did

- Proposed the plan for chapter 1: its sections, and a table showing where each syllabus point is taught.
- Wrote the text of every section:
  - **Part A:** overview, words to learn, the lesson, "Stop and think" questions, an activity, questions, a summary and "Look back".
  - **Part B:** model answers, ideas for pictures and videos, Teaching Patterns, and a "Please check" list.
- Named the source pages it used.

### What Claude did

- Wrote every prompt for Gemini, and improved it after each section.
- Suggested changes to the plan: a split of one overloaded section, and a chapter review at the end.
- Checked the facts and corrected them. Every section needed corrections.
- Tested the questions. It followed every organism through every identification key, and recounted every DNA comparison.
- Replaced questions whose answer the lesson had already given away.
- Split each section into lessons, and added recaps, overviews and missing words.
- Put the answers where only the grader sees them, and wrote guidance for the parent or friend who listens to the student (the "Live Coach").
- Made the lesson files, ran the site's lesson check on them, and opened them in the lesson editor on a test copy of the site.
- Wrote notes for each section: what was corrected, and which pictures and videos to add.
- Drew two evolutionary trees for section 8.

### What nobody has checked

- **Page numbers and question sources.** Claude doesn't have the books, so these are as Gemini gave them. Compare them with the books.
- **Some definitions.** Claude compared key definitions with the official syllabus. Wording that comes only from the textbook still needs checking.

## Checklist for a new chapter

### Before you start

- [ ] Open a new Gemini chat and attach the books and the official syllabus.
- [ ] Ask Claude in the project chat for the prompt that plans the chapter. Name the chapter.

### Plan the chapter

- [ ] Paste the prompt into Gemini. It should answer with a plan only, not with a lesson.
- [ ] Paste the plan into the project chat, and let Claude suggest changes.
- [ ] Send the changes to Gemini, and get the final list of sections.

### For each section

- [ ] Paste Claude's prompt for this section into the same Gemini chat.
- [ ] If Gemini stops halfway, reply "continue".
- [ ] Check that it has depth: about 3,000 to 4,000 words of teaching, with examples worked through. If it reads like revision notes, tell Claude and don't go on.
- [ ] Paste all of Gemini's text, Part A and Part B, into the project chat. Ask for the next prompt in the same message.
- [ ] While Claude makes the lesson files, give Gemini the prompt for the next section.

### When Claude posts the lesson files

- [ ] Download the `.json` files and the notes, `what-changed-and-what-to-add.md`.
- [ ] Open [Lesson Drafts](https://www.laurenstudies.com/study/review/lessons). Under "Add a lesson or lesson plan", use **Or choose a file**, then press **Save as draft**. Load one file at a time, Part 1 first.
- [ ] Open each lesson and read it through. Change what you like in the editor.
- [ ] Compare the page numbers and question sources with the books.
- [ ] Don't publish yet. Do step 2, the words, first. The reason is under "What comes next".

### When all sections are done

- [ ] Ask Gemini for the chapter review, with Claude's prompt.
- [ ] Ask Gemini to check the whole chapter, with Claude's prompt, and paste its list into the project chat. Claude compares it with the finished lessons, because Gemini still has its own uncorrected text.
- [ ] Count the saved lessons on Lesson Drafts and compare the number with the table in this guide.

## The prompt for the next section

Claude writes a full version of this each time, with a list of what the section must cover. This is the pattern to follow:

> Section [number] is done. Now write Section [next number], "[title]", in full. Follow exactly the same instructions, depth and layout as Section [number], with Part A for the student and Part B for the teacher. Write only Section [next number].
>
> Cover the following: [numbered list of points from the syllabus and the plan]
>
> Check every example against every feature you use. State exceptions clearly. Don't ask a question about something that the lesson has already explained. If it doesn't fit in one answer, stop at the end of a main idea and wait for me to say "continue".

## What we learned

- **Say how deep to go.** Gemini's first section was only a few paragraphs for each idea. It improved once the prompt asked for a word count, three worked examples for each idea and one example that looks right but isn't.
- **Work one section at a time.** Asked for more, Gemini shortens everything.
- **Give one complete prompt, ready to paste.** Numbered messages in a file ("Message 1, 2, 3") caused confusion.
- **Expect mistakes in every section.** Gemini sounds equally sure when it is wrong. Section 1 alone needed about 20 corrections. Section 4 used teeth to prove that a pangolin is a mammal, but pangolins have none.
- **Watch for four common faults:**
  - a key whose two choices aren't exact opposites
  - a question about an example the lesson has just explained
  - a rule stated without its exceptions
  - an activity that contradicts the lesson
- **Don't lose finished files.** Claude's posts can get buried between long pasted texts. Every file is also in the Library.

## Where chapter 1 stands

As of 27 December 2026. Lesson Drafts shows what is saved now.

| Section | Lessons | Text |
| --- | --- | --- |
| 1. What makes something alive? | 2 | Ready |
| 2. Naming and grouping living things | 2 | Ready |
| 3. Dichotomous keys | 2 | Ready |
| 4. Animals, plants and vertebrates | 4 | Ready |
| 5. Arthropods | 3 | Ready |
| 6. The five kingdoms | 3 | Ready |
| 7. Ferns and flowering plants | 3 | Ready |
| 8. Evolution and DNA evidence | 4 | Ready |
| 9. Viruses | 3 | Ready |
| 10. Chapter review | Not known yet | Waiting for Gemini |

That is 26 lessons. None had been published on that date.

## What comes next

**Step 2: define the words**, with the Teaching Pattern "Learn the words first". It gets its own guide.

Most of the lessons already have this pattern, with Gemini's words in it and some that Claude added. Those definitions are the starting point for step 2, not the final version.

**Do step 2 before you publish.** Publishing a lesson adds its words to the site's dictionary, and a word that is already there keeps its first meaning. A definition you improve later doesn't replace it. You would have to change it by hand under "Edit dictionary".

Still to come after that: pictures, videos and the other Teaching Patterns. The notes for each section already list which pictures and videos to add, and where.

## Keep in mind

- This course is private study material. Don't open it to other students, and don't share it with other teaching sites.
- If you change a lesson on the site, the site has the newest copy. The files in the Library stay as they were.
- The Lesson Drafts page also has two guides for having another AI write a finished lesson file by itself. That is a different way of working, and chapter 1 didn't use it.
