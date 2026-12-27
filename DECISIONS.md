# Project decisions

Decisions made by the project owner. Check here before asking again.

| Date | Topic | Decision |
| --- | --- | --- |
| 2026-11-18 | Supabase migrations and RLS | The current setup is acceptable for now (RLS on, no public policies, server uses the service role filtered by Clerk user id). |
| 2026-11-18 | Restricting sign-ups | The owner restricts access in the Clerk dashboard. App-side sign-up stays as is. |
| 2026-11-18 | `/study/notes` test page | Removed. |
| 2026-11-18 | Existing tutor chat | Moved to its own tab at `/study/tutor`. `/study` is now the dashboard. |
| 2026-11-18 | Weekly rest day | Chosen by the learner; leave unset for now. |
| 2026-11-18 | Source PDFs and working docs | `docs/` and `docs/sources/` are gitignored. Source PDFs are never published or linked. |

## Standing rules

- Ask before: weaker security, public access, live emails, paid services, production deployment, deleting existing data.
- Minor styling and reversible implementation details: use sensible defaults without asking.

## Roles, review, consent and uploads (2026-11-18)

- Two human roles: **learner** (Lauren, lauren@midio.ae) and **reviewer** (David, david@midio.ae). No "tutor" role was ever implemented, so the name is "reviewer".
- The AI tutor is a server-side feature, not a user or role.
- Role source: Clerk **public metadata** `role` (`"learner"` or `"reviewer"`). Users cannot edit public metadata. Every protected page and action reads the role on the server (`src/lib/auth/viewer.ts`). A missing or unknown role never grants reviewer access. Hidden navigation is not treated as security.
- Reviewer access is scoped to assigned learners only (Lauren), not to every learner.
- Reviewer can see submissions, attachments, private marking guidance and AI feedback. They can add manual feedback, record a human outcome that overrides the displayed status (the original AI assessment is kept), flag incorrect AI feedback, and see a review queue. The reviewer UI is kept simple: a queue and a detail page.
- Everything is preserved: the original answer, every revision, the original AI feedback, manual feedback, and the reviewer identity and time.
- Consent settings are required before AI processing, reviewer access and submission emails. Emails go to David only after consent and live-email approval.
- Private marking guidance goes to the AI only server-side, and never in learner-facing responses.
- Photos: a private Supabase Storage bucket; JPEG, PNG and WebP up to 10 MB; configurable attachment-count limit; content-based type checks; short-lived signed URLs issued only after an authorization check; no public URLs. The Supabase plan is **paid**: do not describe costs as free-tier.
- HEIC: not accepted at launch. Lauren sees a clear message explaining how to send a JPEG instead. Revisit only with a tested conversion path.
- Written answers must survive upload or AI failures.
- Database and Storage changes go in version-controlled migrations and are applied to a live database only with approval.
- 2026-11-18: David–Lauren link uses the `reviewer_assignments` table (approved).
- 2026-11-18: The owner applies migrations themselves in the Supabase SQL editor; Claude supplies the SQL.
- 2026-11-18: Photo viewing links last **15 minutes**. Reviewer and learner get a "Get a new link" button that issues a fresh link after re-checking access.
- 2026-11-18: Clerk IDs: David (reviewer) user_3Lp5sH36C36Bdo6h2ad7bRAXP7G; Lauren (learner) user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u. Assignment seeded in migration 0003.

## AI deferred (2026-11-19)

- **AI tutor and AI feedback: Deferred — awaiting explicit authorization.** No AI provider calls, no AI keys requested, no AI charges, and no AI-generated feedback, grades, hints or explanations.
- Existing AI code is kept but switched off by the code constant `AI_FEATURES_ENABLED = false` (`src/lib/ai/feature.ts`). `/api/chat` returns 404, the tutor page and nav link are hidden, and the AI consent control is hidden.
- After submitting, Lauren sees "Submitted — awaiting review". David reviews manually. Lauren can keep studying while she waits.
- Progress comes only from real submissions and David's recorded reviews.
- Do not ask about an AI provider or an AI-feedback release policy until the owner reactivates this phase.

## Review display (2026-11-19)

- **Cause of the stale "Revisit":** the review was saved and the progress logic was correct. Lauren's page was a copy kept alive in her browser between navigations, and nothing told it that David had saved a review from another session. Review-dependent pages now refresh their server data when they come back into view or the tab regains focus, and have a "Check for new reviews" button.
- One shared status mapping (`src/lib/attempts/review-status.ts`): Clear is green, Developing yellow, Revisit orange, Not assessed light grey. Awaiting review is a distinct blue dashed outline. Each always has a text label.
- Unread feedback uses the new `feedback_views` table (migration 0004). Until it is applied, the "new" badges are hidden and everything else works.

## Export and glossary (2026-11-19)

- **Export assessment for course planning:** reviewer-only and read-only. Downloads Markdown, or a ZIP with images and a manifest. Optional neutral learner label; private guidance is off by default. Excludes drafts, IDs, emails, tokens and links. Exporting never marks feedback as read or changes the queue.
- **Shared glossary:** the course vocabulary is the default content, stored in `glossary_entries` (migration 0005). David edits it at `/study/review/glossary`, using deactivate rather than delete, and can restore the original default after confirming. Lauren sees in-text definition popovers. Until 0005 is applied, the built-in definitions are shown and editing is disabled.
- Database access follows the existing model: RLS is on with no public policies. The server lets learners read only active entries and lets only the reviewer role write.

## Test-data reset before Lauren starts (2026-11-19)

- A one-off reset is prepared in `supabase/maintenance/` (not a migration), with a fixed cutoff of **2026-11-18 19:00 UTC** for Lauren and the introductory assessment. Photo files are deleted through the Storage API script first; the database SQL then runs in one transaction.
- **Awaiting the owner's approval:** the reset must disable the `*_immutable` history triggers inside its transaction (they are re-enabled before commit, and everything rolls back on any error). Nothing has been run.

## Sidebar structure (2026-11-24)

- Student Dashboard (`/study`; the link navigates and a separate chevron expands) → Courses label → Biology (Course Map, Introductory Unit, Resources, Library, Progress), plus Math and Chemistry "Coming soon" pages.
- Coach Dashboard → Review Queue. Glossary and Settings are top level. Administrator Dashboard → Glossary Editor.
- Coach and Administrator are navigation groups, not pages. No new roles were added. The Administrator group shows for the existing reviewer role, because that role already owns the Glossary Editor. A separate administrator role would be a future change.
- All existing URLs are unchanged.

## Resubmission diff spacing (2026-12-01)

- **Cause:** the reviewer's "Changes since attempt N" diff matched bare space tokens between unrelated words. Its tidy step then gave those spaces to the deleted side, so added wording rendered as `Yes,Icompletelyunderstand…`. The stored text was always correct.
- **Fix:** `word-diff.ts` now compares words only. Each word keeps the whitespace that follows it, so spaces and line breaks stay with their own segment. Display only; stored attempts are untouched.
- **Not a bug:** the answer box already pre-fills from the draft, which submission sets to the submitted answer. For intro-q9, attempt 2 kept parts A and B unchanged and replaced part C, and intro-q1 shows an append. So the "all deleted" marking for part C is correct, and the answer box was not changed.

## intro-q9 part C re-investigation (2026-12-01)

- **Verdict: not a bug.** Lauren replaced the part C wording herself. Stored rows: attempt 1 (28 Nov 16:24 UTC) part C was her "Not really, since it only looked at two water amounts…" answer. David's review asked "Does that distinction make sense?", and attempt 2 (29 Nov 16:11 UTC) part C is the reply "Yes, I completely understand what you meant !!". Parts A and B are byte-identical. The only q9 draft row (16:10:57) equals attempt 2, written by the submit step 2 seconds before the insert. All 12 of her drafts equal their latest submissions.
- The answer form starts from the draft, which submission sets to the full submitted answer (every part, including C). No code clears or resets a single part, and the form, page and submit action were unchanged between 24 Nov and the attempt.
- The earlier part C text is preserved in attempt 1. It is not in attempt 2 and cannot be recovered from it.
- Changes: none to behaviour. The draft-to-form mapping moved into `answerFormStart` (`logic.ts`) so it is unit-tested.
- **Open, awaiting owner:** whether to add a prompt (that the earlier answer is shown and will be replaced on submit), a "your review reply goes here" option, or a guard against a later empty/edited draft hiding the submitted text in the form.

## Revising: previous answer shown (2026-12-01)

- When a question has a submitted attempt, each answer box (each part for multi-part questions) shows "Your previous answer" above it. It is read-only, from the **latest submitted attempt** (never a draft), shown as escaped text with line breaks kept. A note says it is for reference and the box is what will be submitted. Not shown on a first attempt.
- Every box is pre-filled from the latest submission (`revisionStart` in `logic.ts`). If a saved draft differs from it, including an empty draft or a single changed part, the boxes stay hidden and submit/save are disabled until she picks "Continue my saved draft" or "Start from my submitted answer". Starting from the submission replaces the old draft on the next autosave. A matching draft keeps her saved support choice.
- The reviewer diff is unchanged. A small correction to a pre-filled answer shows as small added/deleted marks; untouched parts show no marks. Attachments are unchanged.

## Reply threads (2026-12-01)

- One conversation per learner and question, kept apart from answers and reviews. Lauren sees it as "Reply to feedback" under each question's answer and review, separate from the answer box. David sees it on the review page and on a new **Replies** page (`/study/review/replies`, linked from the queue page and dashboard). That page covers questions with no submission yet.
- **A reply is not an answer.** It is stored in a new table, `answer_replies`, and never creates an attempt, review, draft, status, queue item or progress change. Replies can't be edited or deleted: the same permanent-history trigger as attempts and reviews applies.
- Access: only the learner, or a reviewer assigned to her with her reviewer-access consent. This is checked in server code on every read, write and read-marker. The database trigger re-checks assignment, consent and that the sender matches the role. Tables have RLS on with no policies, and browser keys are revoked. The sender always comes from the signed-in session. Learner-facing code never loads marking guidance.
- Unread: a per-person read marker (`reply_reads`) moves forward when the thread is opened. The indicators are a purple Replies panel on each dashboard, a "New reply" badge on the question, and a "Replies (N new)" link on the queue page. **The sidebar is unchanged**, to keep navigation and the queue count untouched. A sidebar badge would be a later change.
- There is no "subject" on reviewer assignments today (one course), so access is per learner. A subject-level rule would need an assignments change.
- Export: each question's thread follows its attempts and reviews under a clearly labelled "Reply thread" heading. Exporting never marks replies as read.
- No emails or notifications.
- Migration `0007_answer_replies.sql` is additive. It is numbered 0007 to avoid confusion with maintenance script 0006, which is not a migration. **Not yet applied.** Note: if the maintenance reset is ever run, it would delete attempts that a reply references. The reset predates replies, so any reply would be after its cutoff, but it should be re-checked before running.

## Messages wording, menu links and red dot (2026-12-02)

- The feature is now called **Messages** in the interface: page titles, dashboard panels, the queue button, "new message" badges and counts, and error and empty states. The reply box keeps "Reply to feedback" (learner) or "Reply to Lauren" (David), and "Send reply". Routes, tables and code names are unchanged (`/study/review/replies`, `answer_replies`). The export still says "Reply thread"; it is a file, not the interface.
- **Owner's choice:** Lauren's menu link opens a new learner-only page, `/study/messages`, listing her threads for every question with the same thread box. David sees only one Messages link (Coach Dashboard, above Review Queue), not one in Student Dashboard. No permissions changed: each page keeps its own `requireRole`, and the menu hides each link from roles that can't open it.
- Red dot: shown left of the Messages label when the signed-in person has unread messages from the other person, using the existing read markers. It has text for screen readers ("New messages: N unread") and is hidden at zero. The Review Queue page's Messages link is now an outlined button with the dot and a count. It clears through the existing open-the-thread behaviour and page refresh. No polling or email.
- No database changes.

## Placement Test — phase A (2026-12-02)

- **Content:** one JSON file per chapter, `placement-chNN.json`, matching the 21 syllabus topics. Questions are `multiple-choice` (2–6 options, with "I don't know" added automatically) or `written` (optional parts). Each question has one `private` object: correct option, model answer, key points, misconceptions, Clear/Developing/Revisit descriptors and a teaching note. Ids are `pt-chNN-qNN`, stable and in order. Any change needs a higher `version`.
- **Files:** real chapter files live in the git-ignored `content-private/placement/`, because they contain the keys. The format (`src/lib/placement/format.ts`), the generated JSON Schema, the importer and one "[Sample]" file are committed. Samples can be checked but never imported.
- **Importer** (`npm run placement:import`): validates everything first, dry-runs by default, and `--apply` writes. It reads only `.env.development.local`, refuses unless the host equals `PLACEMENT_IMPORT_ALLOWED_HOST`, and always refuses the production host. It is insert-only, in one transaction, through `placement_import`, and never updates or deletes.
- **Migration 0008:** `placement_questions` (learner-visible fields), `placement_answer_keys` (reviewer-only; only `src/lib/placement/answer-keys.ts` may read it, enforced by a test) and `placement_chapter_submissions`. All have RLS on with no policies, browser access revoked, and are permanent history. `placement_import` runs with the caller's permissions, and only the server role may execute it.
- **Support used (owner):** not asked on Placement Test questions; the introductory assessment is unchanged. `question_attempts.assistance` may now be empty only for `pt-` questions, enforced by a check constraint. Existing rows are untouched.
- **Visibility (owner):** per chapter. Lauren presses "Submit chapter". David reviews every answer, including multiple choice, where he sees the correct option and a "matches the key" hint and confirms. Lauren sees a chapter's reviews only once the chapter is submitted and every question in it has been reviewed. There is no separate Release switch. Multiple-choice results count Correct, Incorrect and "I don't know" separately. This is built in phase B.
- **Test accounts (owner):** labelled "Test account" in David's queue, and excluded from exports and summaries. Read-only production checks are allowed; always ask before deleting anything, and remind the owner to back up production before any production change.

## Placement Test — phase B (2026-12-02)

- **Format v2:** adds `tier`, five `type`s, the `first_principles` flag (allowed on any type), `skill` from an approved list, `syllabus_ref`, and images with alt text and an optional credit on questions and options. "I don't know" is on by default for every type. The private fields are `correct_option`, `model_answer`, `key_points`, `misconceptions`, `descriptors` and `teaching_note`. Images are at most 2 MB and stored in a private bucket under their content hash.
- **Migration 0008 (revised):** the first draft was applied on the branch only, with empty tables. It is removed by `supabase/maintenance/branch-only-reset-0008.sql`, which refuses production and any data. Adds `placement_chapter_releases` (append-only; off by default; reviewer only) and `submitted`/`reopened` events. Database triggers check that only the learner submits, and only her assigned, consented reviewer reopens or releases.
- **Results (owner):**
  - Lauren sees nothing for a chapter until David releases it.
  - After release she sees only "You answered: right / wrong / you didn't know" for multiple choice, or the outcome label for other types.
  - She never sees the correct option, model answer, key points, misconceptions, descriptors, teaching note, or David's note.
  - Placement reviews never appear in her Progress, badge or dashboard counts.
- **Comments (owner):** Option A. On placement answers, the review box is "Private note — Lauren never sees this". Messages are allowed on placement questions.
- **Multiple choice:** David reviews every answer. "Confirm all that match the key" (one explicit click, per chapter) records only unreviewed matching answers as Correct. Mismatches and "I don't know" are reviewed one by one, as Correct, Incorrect or Didn't know, stored as the existing outcomes clear, revisit and not_assessed, so the queue works unchanged.
- **Learner page:** no tier grouping. Section headings by type: Words to explain, Quick questions, In your own words, Thinking it through, Where might this help you? Tier, skill, `first_principles` and `syllabus_ref` are never selected for Lauren.
- **Answers:** saved as drafts. "Submit chapter" needs every question answered, with "I don't know" allowed. It creates attempts and locks the chapter. David can reopen it.
- **Export:** a Placement Test section, one table per chapter, with: chapter, tier, type, `first_principles`, skill, `syllabus_ref`, answer, result (with "I don't know" separate), released, and teaching note (marked private). The ZIP also includes `placement.csv`.
- **Test accounts:** Clerk public metadata `testAccount: true` (exact). Labelled in the queue and on Placement Results; excluded from exports and placement summaries. Queue counts are unchanged.
- **Menu:** Lauren: Student Dashboard → Messages → Placement Test → COURSES. David: Coach Dashboard → Messages → Placement Results → Review Queue.
- **Known limit:** David's views show the key for the question's latest version. If a question is re-imported at a new version after Lauren answered, his review page shows which version she answered.

## Placement results released per question (2026-12-02)

- A placement result becomes visible to Lauren **as soon as David reviews that answer**, but only once she has submitted the chapter. This covers multiple choice, including "Confirm all that match the key", and written outcomes. Answers stay locked after submit. If David reopens a chapter, its results are hidden until she submits again.
- **Withdraw result**, per question, is append-only, using migration 0009's `placement_result_visibility` table (`withdrawn` / `shown` rows). A review counts as "shown", and the latest event wins, so a new review or "Show result again" brings a withdrawn result back. The database checks that only her assigned, consented reviewer can add a row. Branch only until production is approved.
- **Chapter-level release removed from the screens.** Under per-question release, "release everything now" has nothing left to release. The `placement_chapter_releases` table and its history are kept, untouched, and no longer decide anything.
- **What Lauren sees is unchanged:** "right / wrong / you didn't know" or the outcome label. Never the correct option, key fields or David's notes.
- **New results:** a red dot on the Placement Test menu item, "N new results" on the chapter, and "New" on the question. They clear when she opens the chapter, using the existing `feedback_views` record. Her Progress page and its badge stay limited to the introductory unit, because Placement results live on the Placement Test page.
- **Export:** the per-question column is now "Visible to learner" (`visible_to_learner` in the CSV).

## Outcome labels renamed (2026-12-02)

- **Display only.** Clear → Correct; Developing → Incomplete, needs more; Revisit → Restudy needed (first named "Incorrect, needs restudy", shortened the same day); Not assessed → Not graded, not applicable. Stored values, colours, JSON keys and behaviour are unchanged. There is no migration.
- **One source:** `OUTCOME_LABELS`, `LEARNER_OUTCOME_MESSAGE` and `DESCRIPTOR_LABELS` in `src/lib/attempts/logic.ts`. Badges, panels, the grading form, Progress, Placement Results, the private descriptor headings and both exports read from these.
- **Lauren sees each reviewed outcome with its agreed message.** This applies to her assessment review panel, the Progress panel, the Progress table row, and Placement Test written results. Summary count badges and "reviewed then" history show the label only. Her introductory review panel still shows David's feedback, as before (that box is "Feedback for Lauren"). Placement notes stay private.
- **Multiple choice:** "right / wrong / you didn't know" is unchanged, and there was no leak of outcome labels into it.
- **Exports:** nothing outside the app reads them. Inside the app, the Placement Test export counted results by matching label text, so it now counts by stored category. The private tutor guide's category labels are updated to match, with ids unchanged; they are not shown anywhere.

## Placement tracking: lists and Mark as read (2026-12-02)

- **Scope: Placement only** (David's choice). The shared Review queue keeps introductory answers exactly as before and shows a "Placement Test: To review N · Graded N" line linking to Placement Results; Placement answers are no longer listed there. Introductory threads and feedback keep their old "read when opened" rule. The Review queue menu count is introductory answers only; Placement Results has its own count of new answers.
- **One list per answer, from its latest state:** To review (no review, or reopened after the review; oldest submission first, then chapter, then position), Graded (reviewed; filters All / Correct / Incorrect / Incomplete / I don't know / Withdrawn; sort by question order or most recently graded), Not answered (no submitted attempt). Replies lists Placement threads with unread messages. "Restudy needed" counts as Incorrect; multiple-choice "Didn't know" counts as I don't know.
- **New until Mark as read.** Opening, viewing, reloading or signing in never clears it. Items: David — new answer (an answer waiting in To review) and new reply; Lauren — new result (keyed by review id, so a re-grade is new again) and new reply. Mark as read per item, Mark all as read per list, Mark as unread for David's answers. Menu dots use the same state.
- **Migration 0011 `read_marks` was necessary:** nothing recorded the reviewer reading an answer; `feedback_views` can only point at reviews and allows one row per review; `reply_reads` is updated in place. 0011 is append-only (latest row wins), RLS on, no policies, browser privileges revoked, insert-checked by trigger. The old tables are still read as the starting point, so items already seen stay read.
- **List state** is in the link and remembered in a small cookie (the list choice only) so David returns to the same list.

## Signed-in home page removed; profile menu in the header (2026-12-02)

- **The "welcome" page** was the signed-in view of the home page ("/": Continue studying + Clerk avatar). It had no consent, role or onboarding logic. It is removed: a signed-in visitor to "/" is redirected by `src/proxy.ts` (learner → `/study`, reviewer → `/study/review`, David's choice; no role yet → `/study`, as before). Signed-out visitors still see the home page.
- **After sign-in/sign-up** Clerk returns to "/" (ClerkProvider fallback props), so the same rule decides the landing page.
- **Profile settings:** Clerk's standard `UserButton` (Manage account → Clerk's account page, Sign out) at the top right of the dashboard header, the one place for profile settings. Reviewer-access and AI consent stay on Settings, unchanged.

## Approval before any content (2026-12-27)

- **Rule (owner):** visitors may sign up, but nobody can read any content without an account the Administrator has approved. Approved means the account has a `role` in Clerk public metadata.
- **One check:** `getViewer` in `src/lib/auth/viewer.ts`. An account with no role is sent to `/waiting` before any content loads. `tests/approval.test.ts` fails if a page under `/study` does not start with `getViewer` or `requireRole`.

## Rebuild, first part (2026-12-27)

- **Ellee and Lauren Studies (owner):** this app is the first version of the Ellee.org LMS, and LaurenStudies.com is the first site on it. Everything that belongs to the site (name, logo, colours, front page) is in `src/site`. The rest is the shared system. New shared tables carry the site id `lauren-studies`.
- **Look (owner):** "Margin". Colours and corners are only in `src/site/theme.css`; components never hold their own colour.
- **Front page:** titles, questions and short examples written for the page only, never lesson content.
- **Sign-ups list** (`/study/admin/sign-ups`): approving makes someone a student (`role: learner`) and links them to the Administrator who approved them. The student still chooses in Settings whether their work is shared. Declining sets `approval: declined`. Staff roles cannot be given here.
- **Menus:** one per role.
- **Administrator and reviewer (owner):** separate roles. A reviewer grades and answers messages for the students linked to them. Only an Administrator opens Sign-ups, People, Lesson Drafts, Teaching Patterns, Export and Edit dictionary.
- **How the Administrator is stored:** Clerk public metadata `{"role": "reviewer", "administrator": true}`. The site before the switch ignores the second key, so it can be set early and going back stays safe. A `role` value of "administrator" is not recognised and would lock the account out.
- **People page** (`/study/admin/people`): changes the role of anyone already approved. Nobody can change their own role, so one Administrator is always left. "No access" keeps the person's work.
- **Planned:** Subject Content Creator and Coach get their own roles when their pages exist. Linking a reviewer to a student waits for the student's agreement, because the current consent names David only.
- **Lessons and grading:** the page margin holds the contents list and the name of each activity. Grading shows what a good answer contains beside the student's answer.
- **Previews:** the previews Vercel makes for pull requests have no Clerk keys but do have the live database keys. They show the front page, privacy page and terms only (`src/lib/auth/preview.ts`).

- **Live (owner):** the owner merged this on 2026-12-27.
- **Region (owner):** the app's functions run in Singapore (`vercel.json`), near the database and most users.
- **Privacy and terms (owner):** `/privacy` and `/terms` are public (`src/site/legal.tsx`). No data is sold or shared. They must stay true: update them in the same pull request as any change to what is stored, who sees it, or which services are used.
- **Footer (owner):** the copyright line reads "Copyright LaurenStudies.com".

## Agreement by a parent or guardian (2026-12-27)

- **Rule (owner):** nobody under 18 gets an account without a parent or guardian agreeing first. A child signs up with the parent's email address, unless the child has their own.
- **Where it is enforced:** `decideSignUp` in `src/lib/auth/approvals.ts`. An account needs an answer on record (18 or older, or a parent agreed) for the current privacy page and terms. For a child, the Administrator also ticks that they wrote to the parent and the parent confirmed. The question on the sign-up page only guides people; the waiting page records the answer.
- **What is stored:** `account_consents` (migration 0014), append-only, newest row wins: who agreed, their email address, when, the version, and who checked. Nothing about the child is asked. The site itself sends the parent no email about the account.
- **Withdrawing:** in Settings or on the waiting page. Access and sharing stop at once, and the account goes back to Sign-ups with any request to delete. Deletion is done by hand, because the history tables block it on purpose.
- **Accounts approved before this** are not asked and keep working.
- **One account per email address** (Clerk). A parent with an account, or with two children, adds a plus sign and a word to their address. Later, one parent account with several children may be better.
- **Versions:** `policyVersion` in `src/site/site.ts`. Version 1 was the first privacy page and terms; version 2 added this agreement. Raise it when people must agree again.
- **Contact address (owner):** never in plain text in the code or on a page. A button puts it together (`ContactAddress`).
- **Security:** pages cannot be framed by another site, and browser keys have no rights on any table the app uses.

## Words and their meanings (2026-12-27)

- **Owner:** a word that a section studies goes into "Learn the words first", before that section. A word that is only mentioned gets a tooltip, and can be studied later. "Arachnid" in an overview is a tooltip; the section on arachnids studies it.
- **Owner:** the student sees the meaning that applies, marked as such, and only those other meanings that the teacher ticked or added.
- **Owner:** the student writes at least two sentences for each word, with the meaning that applies, before "I know these words" can be pressed. More are welcome, and the rest of the lesson stays readable. There is one box per meaning, and Enter moves the sentence into the list above it. A sentence needs three words, and the same one twice is refused. This replaces "one sentence or many". The sentences are never graded and never permanently saved. They stay in the student's browser (`src/lib/lessons/sentences.ts`), and the student erases them with "I know these words" when satisfied. Do not send them to the site.
- **Owner:** the link for looking a word up goes to Merriam-Webster, because it shows where words come from, in a new tab. It is set in `src/site/site.ts`.
- **Glossary and dictionary:** the glossary is the course's own list, which students read. The dictionary is Open English Wordnet, which the editor searches (`src/lib/dictionary/open-wordnet.ts`, from a pinned data package, CC BY 4.0). It lacks many biology terms and is sometimes wrong, so nothing is ticked beforehand.
- **Which meaning a tooltip shows:** the one studied in this section or last studied before it, then the lesson's own tooltip word, then the glossary's first meaning. Text inside Teaching Patterns, exercises and questions has no tooltips, because they could give an answer away.
- **Publishing:** adds the lesson's words and meanings to the glossary of its subject. A word that is there keeps its first meaning and gets the new one beside it. A new version of a lesson replaces only the meanings that lesson gave. A word that was switched off stays off.
- **Highlighting (owner):** a highlight becomes a Teaching Pattern, or later a question in a final section exam, which is a separate task. "Define" is the first one.
- **Apply migration 0021 before deploying the code that uses it.**

### Editing the glossary (2026-12-27)

- **Owner:** a word is edited where it stands in the list, with the open dictionary's meanings beside it. Each meaning can have example sentences, a note and a picture, as in "Learn the words first". A word can say where it comes from, also in "Learn the words first".
- **Owner:** the page links to the lessons that teach the word in "Learn the words first", and only there. A later pattern that defines words is added to `WORD_PATTERNS` in `src/lib/lessons/words.ts` and must hold its words in `props.terms`.
- **Owner:** each lesson keeps its own copy of a meaning. After a change the page offers to put it into the lessons, each as a new draft; publishing stays a separate step. A tooltip in the same lesson that said the same changes with it. What the glossary leaves empty stays as the lesson has it. A lesson with unfinished writing is left alone, because a new version would force a choice between the two.
- **Reviewed:** saving a word, or "mark as reviewed", counts. A lesson that brings a new meaning undoes it.
- **A meaning that a person changes, also by adding an example,** no longer belongs to its lesson, so a new version of that lesson does not replace it.
- **Pictures** uploaded for the glossary are open to students of that word's subject (migration 0022).
- **Apply migration 0022 before deploying.** Without it, plain definitions can still be edited and the page says what is missing.

## Lesson editor (2026-12-27)

- **Owner:** lessons are written on the site: text first, then pictures and YouTube videos, then words, then Teaching Patterns. The editor is BlockNote. Do not add its `@blocknote/xl-*` packages, which are GPL or paid.
- **Format:** a lesson stays a `lesson/v1` file. Text is edited in place. Everything else is a card that holds its block unchanged, so a lesson from the API opens and saves back with the same content, answers and coach guidance.
- **Unfinished lessons:** `lesson_working_copies` (migration 0018), saved as the Administrator types. "Check and save version" runs the full check and adds a normal version. Two windows cannot save over each other.
- **Uploaded pictures:** private bucket `lesson-images`. The site checks for an approved account on every view. The browser makes a picture smaller before sending it, which also removes where it was taken.
- **Italics, bold and links:** a lesson with `"textFormat": "markdown"` may use `*italic*`, `**bold**` and `[words](https://address)` in its text (`src/lib/lessons/rich-text.ts`). Lessons without it show those signs as typed, so older ones look the same and keep their hash. Titles, words, questions and Teaching Patterns are still plain.
- **Words:** see "Words and their meanings".
- **Answers and coach guidance:** written beside the activity, kept in the lesson's `private` part. A graded question that is changed gets the next question version when the lesson is saved as a version, so an old answer is never graded as an answer to new wording.
- **Owner:** patterns done with a real person come first in the list: Talking heads, Explain it to someone, Perform and report.
- **Apply migration 0018 before deploying the code that uses it.**

## Published lessons and saved work (2026-12-27)

- **Publishing:** an Administrator opens a saved lesson and publishes that version. Every approved student can then read it at `/study/lessons/<subject>/<id>`. A newer version stays hidden until it is published too. Hiding a lesson keeps all work. Lesson plans are never published.
- **History:** `lesson_publications` (migration 0015) is append-only, newest row wins.
- **Private part:** student pages read only the `published_lessons` view, which has no answers or teacher notes. Self-checking patterns still hold their own answers in the page, as before.
- **Saved work:** `lesson_entries` holds what a student typed, one row per block and lesson version, saved over as they type. It is not submitted work, and no reviewer page shows it. A new lesson version starts from the student's earlier answers when the block is still the same kind.
- **Fields:** `src/content/teaching-patterns/responses.ts` lists every field a block can save. Anything else a browser sends is dropped.
- **Menu:** the introduction unit is now "Introduction". A subject's "Lessons" link appears with its first published lesson, so Mathematics and Chemistry stay out of the menu until then.

## Answers from lessons, sent for grading (2026-12-27)

- **What is graded:** an activity with a `question` in the lesson file. The student presses "Send for grading". Everything else is practice and stays with the student.
- **Storage:** a sent answer is a row in `question_attempts` (migration 0016), so history, reviews and "new feedback" work as they do for the introduction. The question ID starts with `ls-` and is made from the subject, lesson and question ID, because question IDs are only unique inside one lesson.
- **Version:** the row points at the saved lesson version the student answered. The grader always sees that wording and that version's written answer, even after the lesson changes.
- **Who sees it:** the reviewers linked to the student, and only when the student has turned on "Let David review my work". Without that, the answer is saved but cannot be sent.
- **Grading answers:** read only by `markingFor` in `src/lib/lessons/sent.ts`, which checks the reviewer first. Never on a student page.
- **Not built:** messages about a lesson answer, photos with a lesson answer, and lesson answers in the export.

## Teaching Patterns and the lesson API (2026-12-27)

- **Owner:** the patterns come from Ellee, which David founded and owns. They are called Teaching Patterns, never "Learning Patterns".
- **Owner:** each pattern is a React component with props, documented in `guides/teachingpatterns.md`. Another AI gets `guides/lesson-instructions.md`.
- **Owner:** a lesson reads like a textbook chapter, with videos, Teaching Patterns and real-world exercises. Every major section opens with an overview. Every graded question must come with a clearly written answer for the grader, so a lesson without one is refused.
- **Owner:** every pattern has some "forced" interaction. "Mark as done" works only after the pattern's minimum, and says what is still to do. All minimums are in `src/content/teaching-patterns/done.ts`. The owner reviews the patterns one by one, so expect them to change. The rest of the lesson stays readable, and an answer can still be sent for grading before the pattern is done.
- "Done" and other progress are saved with the answers in fields that start with `_`. They are never sent to a grader. The Live Coach can't mark a pattern as done from an email yet.
- **Default, not yet confirmed by the owner:** the API only saves drafts. Publishing to students is a later step.
- Answers to graded questions live in the lesson's `private` part, stored in a separate column. Patterns that check themselves in the browser hold their answers in props, so they cannot be graded.
- Migration 0012 is additive. David applied it to production on 2026-12-27.
- Each draft and key records its teaching site (`lauren-studies` today), so sites on Ellee can later share lessons without their IDs clashing. This is migration 0013. **Apply it before deploying the code that uses it.**
- 2026-12-27: Lessons can carry guidance for a Live Coach, the person outside the site a student explains or shows something to. It sits in `private.coaching`, because it can give answers away, and it is optional, so older lessons stay valid.

## Live Coach emails (2026-12-27)

- **Owner:** in "Explain it to someone" and "Perform and report", the student names a real person outside the site. That person gets an email with the lesson explained in simple terms, or for someone who knows the topic, then replies with notes and says whether they would listen again or to future lessons. It is coaching, never pass or fail.
- **Owner:** emails come from LaurenStudies.com, not Ellee.org. Each teaching site sends from its own domain and its own Resend account.
- **Switch:** `LIVE_COACH_EMAILS` (see README). Empty means off, so merging this sends nothing. A list of addresses allows a test with those people only. While a list is set, an Administrator sees "Send a test email" on the Live Coaches page. It writes only to the listed addresses, and nobody can type another one.
- **Limits, enforced by the database** (`check_coach_invitation`, migration 0017): one open request per activity, three per activity in all, ten a day and 60 in 30 days per student (owner), 40 a day for the whole site, and at most three other students per address in 30 days.
- **A second email needs the coach's yes:** "listen again" for the same activity, "future lessons" for another one.
- **Don't email me again:** in every email, for the whole site and for good. The address is removed and only its hash is kept in `coach_stops`. "+word" and Gmail dots are ignored, so another spelling does not get past it.
- **Under 18:** the parent or guardian on record gets an email and approves each coach once. They can take it back from the same link. A parent who is the coach has nothing to approve. An account with nobody on record must say it belongs to an adult first.
- **Private links:** 256 random bits, only the hash is stored. The coach's link works for 30 days and the parent's for 14. Opening a link changes nothing, because mail programs open links to check them; every change needs a button.
- **What a coach sees:** the first name the student typed, the lesson title and the activity's guidance. Never the student's answers, account or address. Names allow letters only, so they cannot carry a link.
- **Who reads the reply:** the student, under the activity, and the reviewers who may review that student, on the Live Coaches page. Coaches' addresses show to an Administrator only.
- **Course news:** a coach can tick a box to hear about courses. The site only lists them for the Administrator and sends nothing.
- **Deleting:** these rows can be deleted on request. They are not permanent history.
- **Privacy page and terms:** version 3. Accounts still waiting for approval are asked to agree again; approved accounts are not.

## Email notifications (2026-12-27)

- **Owner:** notify anyone concerned by email about messages, answers to grade, graded answers, and new or revised content. Sign-ups waiting for approval were added by us.
- **Switch:** `NOTIFICATION_EMAILS` (see README), separate from the Live Coach switch. Empty means off, so merging this sends nothing.
- **What an email holds:** that something is waiting, how many, lesson titles and links. Never an answer, a message, a grade or a person's name, because a child's account may use a parent's address.
- **Told first:** nobody gets an email before the site has shown them a notice about it (`notification_people`). That notice appears once emails are open to their address. Every kind starts switched on. News from before that moment is never emailed.
- **Who hears what:** a student about their own work and new content; a reviewer only about students linked to them who let them review; an Administrator also about Sign-ups. The role is read from Clerk again before every email. Unconfirmed addresses, and addresses that asked Live Coach emails to stop, get nothing.
- **Grouping:** a job looks every ten minutes. News waits ten minutes so that events close together share one email, and nobody gets more than one an hour. Lessons wait 20 hours, or join an email that is leaving anyway. Things already read or graded are left out. Nothing older than two days is sent.
- **Limits, enforced by the database** (`claim_notification`, migration 0019): 60 a day, and fewer when Live Coaches need part of Resend's free 100 a day. What does not fit waits for a later run.
- **How it finds news:** by reading the existing tables, not by adding a step to saving. A problem with emails can therefore never stop an answer, message or grade from being saved. Replies in `answer_replies` are covered whatever they are about, so messages on lesson answers will be included when they are built.
- **Not covered:** the Introduction unit and the dictionary, which have no publishing step to look at.
- **Stopping:** each kind in Settings, or a link in every email that stops them all without signing in.
- **The older "Email copies of my submissions" choice** is about sending the work itself. It stays unused.
- **Privacy page and terms:** version 4. Accounts still waiting for approval are asked to agree again; approved accounts are not.

## Subjects for each student (2026-12-27)

- **Owner:** each student gets their own subjects. An Administrator ticks them on the People page. A student can ask for another subject on Home, and saving the ticks answers it.
- **No subject until it is given:** a newly approved student has none. The students who were on the site before got Biology, which was all there was to read.
- **What it covers:** lessons in lists and by link, their pictures and dictionary words, saving and sending answers, Live Coach requests, emails about new lessons, and the Biology pages (Introduction, Course Map, Placement Test, Resources). Staff see every subject.
- **What a student keeps:** their own sent answers and feedback stay on Progress when a subject is taken away. What they typed in a lesson comes back with the subject.
- **Checked twice:** by the pages, and by the database for answers, coaches, pictures and emails (migration 0020).
- **Before script 0020 is run** everyone sees what they saw before. If the table is there but can't be read, students see no lessons.
- **Glossary:** each word belongs to one subject. The same word can stand in the glossary of several subjects, each with its own meanings (migration 0021).
- **A student without Biology** has no menu link to the Glossary and Progress, because those sit under Biology. Move them when there is such a student.
- **Later:** a short lesson without a subject should be open to every approved student. The lesson format asks for a subject today, so there are none yet.
- **A Live Coach** still reads what the Administrator wrote for the coach, whatever the subject.
