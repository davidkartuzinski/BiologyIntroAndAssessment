# Step 1: Raw Lesson Material

How the text of a lesson is made, from an empty page to a lesson saved on the site. It is written for someone who has never done it, or who has been away for a month.

Last updated 27 December 2026, after the review of Biology, chapter 1.

## The short version

1. **David** gives Gemini the books and a prompt.
2. **Gemini** writes one section of a chapter.
3. **David** pastes Gemini's text into the Claude project chat.
4. **Claude** checks and corrects it, and turns it into lesson files. Claude also writes the prompt for the next section.
5. **David** loads the files on the Lesson Drafts page and reads them through.

Repeat until every section is written. Then review the whole chapter:

6. **Claude** puts the corrected chapter into one file.
7. **Gemini** checks that file against the books, in a new chat.
8. **Claude** checks each of Gemini's findings, corrects the lessons, and sends new versions of the ones that changed.
9. **David** loads those.

The result is complete, reviewed text with questions and answers. The words, pictures and videos come in later steps.

**One rule prevents most mix-ups:** what goes into the site always comes from Claude. Gemini's text never goes straight into the site.

## Where everything is

| What | Where |
| --- | --- |
| The site | [LaurenStudies.com](https://www.laurenstudies.com), one teaching site built on Ellee, David's learning system |
| Unfinished and saved lessons | [Lesson Drafts](https://www.laurenstudies.com/study/review/lessons), in the menu under "Whole site". You must be signed in as Administrator. |
| Claude | The project "Lauren Studies" on claude.ai. Its main chat is where Gemini's text is pasted. |
| Lesson files and notes | That project's Library, in the folder `biology`, with one folder for each section |
| The full prompts for Gemini | The same folder, in `gemini-prompts.md` |
| The whole chapter in one file | The same folder, in `whole-chapter` |
| Gemini | Two chats for each chapter, both with the books attached: one to write it, and a new one to review it |

## Words used in this guide

- **Chapter:** one topic of the syllabus. Biology has 21.
- **Section:** one part of a chapter, written by Gemini in one go. Chapter 1 has ten.
- **Lesson:** what the student opens on the site. A section becomes two to four lessons, so that each is short enough to study.
- **Part A and Part B:** Gemini's two halves of a section. Part A is for the student. Part B is for the teacher, with the answers.
- **Lesson file:** a file ending in `.json` that the site can load. You never need to edit it by hand.
- **Teaching Pattern:** a ready-made activity from Ellee, such as "Learn the words first" or "Explain it to someone".
- **Version:** each lesson file has a version number. Loading a file with a higher number replaces the draft on the site. The earlier version is kept.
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
- Gave the finished chapter to Gemini for the review, and pasted both lists of results into the project chat.

### What Gemini did

- Proposed the plan for chapter 1: its sections, and a table showing where each syllabus point is taught.
- Wrote the text of every section:
  - **Part A:** overview, words to learn, the lesson, "Stop and think" questions, an activity, questions, a summary and "Look back".
  - **Part B:** model answers, ideas for pictures and videos, Teaching Patterns, and a "Please check" list.
- Named the source pages it used.
- Reviewed the finished chapter in a new chat, in two rounds: first the content, then the page numbers and question sources.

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
- Drew four pictures: two evolutionary trees, a branching key and two plant stems.
- Put the finished chapter into one file for the review, with a reference number on every item.
- Checked each of Gemini's findings before changing anything, and corrected the lessons that needed it.

### What to know about the checks

- **Page numbers and question sources:** Gemini reported on every page and question that the lessons cite, and the mistakes it found are corrected. Claude doesn't have the books, so it couldn't confirm Gemini's report.
- **Definitions:** Gemini reported that all nine exact syllabus definitions match the syllabus word for word.
- **Nobody has yet compared the text with the books by hand.** If something matters a lot, open the page yourself.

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
- [ ] Don't publish yet. Do step 2, the words, first. The reason is under "What comes next".

### When all sections are written

- [ ] Ask Gemini for the chapter review section, with Claude's prompt. This is a section for the student, and Claude makes lessons from it like the others.
- [ ] Count the saved lessons on Lesson Drafts and compare the number with the table in this guide.

### Review the whole chapter

Don't add pictures, videos or changes of your own on the site until the review is finished. A corrected file from Claude wouldn't include them. If you have already changed a lesson, tell Claude which one.

**Round 1: the content**

- [ ] Ask Claude for the whole finished chapter in one file.
- [ ] Open a **new** Gemini chat. Attach the chapter file, the books, the exam papers and the syllabus. The old chat still holds Gemini's own uncorrected text.
- [ ] Paste the prompt "Check the content" from `gemini-prompts.md`. It asks Gemini to check one section at a time. Reply "next section" until all are done. For chapter 1, Gemini sent one list for the whole chapter instead, and that worked too.
- [ ] If Gemini offers to make a corrected file, say no. It wouldn't match the lessons on the site.
- [ ] Paste Gemini's lists into the project chat. Claude checks each point and keeps only the ones that are right.

**Round 2: the page numbers**

- [ ] In the same Gemini chat, paste the prompt "Check the page numbers". If Gemini stops halfway, reply "continue".
- [ ] Paste the result into the project chat.

**Load the corrections**

- [ ] Wait until Claude has the results of both rounds, so that you load each lesson only once.
- [ ] Load the files Claude sends on [Lesson Drafts](https://www.laurenstudies.com/study/review/lessons), in the order of their numbers. Lessons that aren't in the list stay as they are.
- [ ] If the site says that a newer version was added after you started writing, and you want Claude's corrections, choose **Use version 2 instead** (or whichever number it shows). This removes the changes you hadn't saved as a version.
- [ ] Check that Lesson Drafts shows the new version number beside each lesson you loaded.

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
- **Review the corrected text, in a new chat.** Gemini would otherwise check its own old draft.
- **Check the checker.** Some of Gemini's findings are right and some aren't. It reported four wrong question numbers that were really the numbers in our own lessons. The sources now show both numbers, so that nobody mixes them up.
- **A review finds what writing misses.** Here it found words used before they were explained, answers to key questions that left out the name, and two missing drawings.
- **Don't lose finished files.** Claude's posts can get buried between long pasted texts. Every file is also in the Library.

## Where chapter 1 stands

As of 27 December 2026. Lesson Drafts shows what is saved now.

| Section | Lessons | Text |
| --- | --- | --- |
| 1. What makes something alive? | 2 | Reviewed |
| 2. Naming and grouping living things | 2 | Reviewed |
| 3. Dichotomous keys | 2 | Reviewed |
| 4. Animals, plants and vertebrates | 4 | Reviewed |
| 5. Arthropods | 3 | Reviewed |
| 6. The five kingdoms | 3 | Reviewed |
| 7. Ferns and flowering plants | 3 | Reviewed |
| 8. Evolution and DNA evidence | 4 | Reviewed |
| 9. Viruses | 3 | Reviewed |
| 10. Chapter review | 5 | Reviewed |

That is 31 lessons. None had been published on that date.

- **Saved on the site:** the 26 lessons of sections 1 to 9, all as version 1.
- **Still to load:** 20 files, which are 15 corrected lessons and the five lessons of section 10. They are in the project's Library, in `biology/chapter-1-load-in-order`. They can be loaded as drafts now: the words are reviewed on the site, so no file has to be loaded again for step 2.

## What comes next

**Step 2: define the words**, with the Teaching Pattern "Learn the words first". Open the draft in the editor, press "Edit" on "Learn the words first", and choose a word under "Compare a word with the dictionary". Your own meaning comes first. Keep it, change it, or choose another. This step gets its own guide later.

Most of the lessons already have this pattern, with Gemini's words in it and some that Claude added. Those definitions are the starting point for step 2, not the final version.

**Do step 2 before you publish.** Publishing a lesson adds its words to the site's glossary, and Lauren sees them there. A new version of the same lesson replaces the meanings that lesson gave. Meanings from other lessons, or changed by hand under "Edit glossary", stay as they are.

Still to come: pictures, videos and the other Teaching Patterns. The notes for each section already list which pictures and videos to add, and where.

## Keep in mind

- This course is private study material. Don't open it to other students, and don't share it with other teaching sites.
- If you change a lesson on the site, the site has the newest copy. The files in the Library stay as they were.
- The Lesson Drafts page also has two guides for having another AI write a finished lesson file by itself. That is a different way of working, and chapter 1 didn't use it.
