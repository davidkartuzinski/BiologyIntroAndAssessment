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
