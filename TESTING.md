# Testing

## Automated

```bash
npm test     # content validation, role parsing, upload checks, status precedence
npm run lint
npm run build
```

Checked automatically or by request against a production build (2026-11-19):

- Signed-out requests to `/study/review`, `/study/settings` and the assessment page redirect to sign-in and contain no learner data or marking guidance.
- A signed-out `POST /api/attachments` returns 401.
- Missing, misspelled or unknown roles (`"Reviewer"`, `"tutor"`, `"admin"`, none) never become reviewer (`tests/roles.test.ts`).
- Uploads are checked by file bytes. PDF, HEIC and empty files are rejected, as are files over 10 MB or over the per-question count (`tests/attempts.test.ts`).
- A human review overrides the displayed status, and the AI result is kept (`tests/attempts.test.ts`).
- Learner pages do not import private tutor guidance (`tests/content.test.ts`).
- Photo removal (`tests/attempts.test.ts`):
  - Removing one photo leaves the others in place.
  - A removed photo is not included in the submission.
  - The same file can be chosen again after removal.
  - Removing a photo while it is uploading stops it from reappearing, and the stored copy is deleted.
  - Photos that belong to a submitted attempt cannot be removed.
- Review by question (`tests/attempts.test.ts`):
  - Three attempts produce one queue item, for attempt 3.
  - Reviewing attempt 3 resolves the question. Earlier attempts are kept and are not given reviews of their own.
  - Attempt 4 reopens the question.
  - A draft does not replace a submission.
  - Reviewing an older attempt is refused while a newer one is waiting.
  - "Reviewed" shows the actual outcome; it does not mean mastered.

## Manual results (owner, 2026-11-19)

These passed:

- Lauren is refused the review pages.
- The consent switch saves.
- Drafts save automatically.
- Revisions keep earlier attempts.
- JPEG is accepted; HEIC and PDF are refused, and the written answer stays.
- Photo links expire after 15 minutes, and "Get a new link" works.
- David's queue and review work.
- Switching off consent empties the queue.

## New manual checks: photo removal and review by question

As **Lauren**:

1. Type an answer and upload two JPEGs. Each shows a filename and thumbnail. Press "Remove attachment" on one. The other photo and the written text should stay.
2. Choose the same file again. It should upload.
3. Choose a large photo and press "Remove attachment" while it says "Uploading…". It should not come back, even after refreshing the page.
4. Use Tab to reach "Remove attachment" and press Enter. It should remove the photo without submitting the answer.
5. Submit. The photo should appear under the submitted attempt with no remove button.
6. Submit three attempts. Attempt 3 should appear as "Latest submission". Attempts 1 and 2 should be under "Earlier attempts — history", labelled "Superseded by attempt 3".

As **David**:

1. The question should appear once, as "Attempt 3 (latest of 3)". The review page should say "Attempt 3 — latest submission", with attempts 1 and 2 under "Previous attempts — history only".
2. Review it. The question moves to "Reviewed", and the awaiting count drops by one, not three.
3. Have Lauren submit attempt 4. The question goes back to "Awaiting review" and points to attempt 4. Attempt 3's review is still shown in the history.
4. Open attempt 4, have Lauren submit attempt 5, then save your review of attempt 4. It should be refused with a warning, keep your comments, and link to attempt 5. Attempt 5 should stay "Awaiting review".
5. Review an attempt as "Revisit". Lauren's Progress page should show "Reviewed: Revisit — another attempt suggested".

## Original manual checks with real accounts

These need the two Clerk accounts and the live Supabase project, so they have not been run yet.

As **Lauren** (role `learner`):

1. Open `/study/review` and `/study/review/<any id>`. Expect "You do not have access to this page".
2. Settings: switch on "Let David review my work" and save.
3. Assessment: type an answer, wait a few seconds, and refresh. The draft should still be there.
4. Submit, then edit and submit again. Both attempts should appear under "Your submitted attempts".
5. Upload a JPEG to Q11. Then try a HEIC and a PDF; both should be refused with a message, and the written answer should stay.
6. Choose "View photo", wait more than 15 minutes, and reload the image link. It should fail. "Get a new link" should work.

As **David** (role `reviewer`):

1. The "Review queue" link appears. Lauren's submissions are listed under "Awaiting review".
2. Open a submission. You should see the answer, photos, and private marking guidance. Save a review. The status changes to "Reviewed", and the earlier review (and any AI feedback) is still listed.
3. Have Lauren switch off reviewer access. The queue should become empty.

With any other signed-in account (no role): answers cannot be saved and the review pages are refused.

In Supabase, try `update public.question_attempts set answer = '{}' where true;`. It should fail with "permanent history".

## Round 3 manual checks: review colours, counts, support and unclear words

Results so far: all photo-removal steps and David steps 1–4 passed. David step 5 (Revisit shown to Lauren) failed because Lauren's page was stale (see `DECISIONS.md`). Repeat these:

As **David**:

1. On the dashboard, the blue "Awaiting review" card shows the number of questions (not attempts) awaiting review, or "No submissions awaiting review". The "Review queue" link in the sidebar shows the same number.
2. Open a submission. Above the review form, "Support used" shows the full wording (for example "Independent (I)"), and "Word or phrase Lauren found unclear" shows her text in normal dark type, or "None recorded".
3. Save a review as Revisit. It appears as an orange panel: "Outcome: Revisit", "Reviewed by you", and the date. The queue count drops by one.

As **Lauren**, with her Progress page already open before David saves the Revisit:

4. Switch back to the tab (or press "Check for new reviews"). The question shows an orange "Reviewed: Revisit" badge, the line "Another attempt suggested", and a "New feedback" label. The sidebar Progress link shows a count of new reviews (only once migration 0004 has been applied).
5. Reload the Progress page. The orange panel says "Reviewed by David" with the date, and the "New feedback" label and sidebar count are gone. The review itself is still shown.
6. Check that the assessment page shows the same orange panel under her latest submission, and that the dashboard shows the coloured counts.
7. Submit a new attempt for that question. It returns to the blue dashed "Submitted — awaiting review", and the earlier Revisit appears only in the history.

Colours: Clear is green, Developing yellow, Revisit orange, and Not assessed light grey. Awaiting review is a blue dashed outline. Each always carries its text label.

## Round 4 manual check: changed wording in David's review panel

Round 3 passed (owner, 2026-11-19).

1. As Lauren, submit "I checked the cable placed the fuse." for a question, then submit "I checked the cable and replaced the damaged plug."
2. As David, open the latest attempt. The answer itself shows "placed" and "fuse." crossed out on a light red background, and "and replaced" and "damaged plug." in italics on a light green background. A legend reads "Added wording" / "Deleted wording". There is no extra panel.
3. Open attempt 1 (a first submission) and an attempt whose text did not change. Both show the normal answer styling with no markings.
4. For a multi-part question, only the parts that changed show markings. Line breaks are kept.
5. As Lauren, the assessment and Progress pages show her answers with no markings.
6. Previous attempts, history, the queue, counts and photos look and behave exactly as before.

## Round 5: export and shared glossary

Automated (`tests/export.test.ts`, `tests/glossary.test.ts`):

- **Export:**
  - Only an assigned, consented reviewer can export; other learners and other roles cannot.
  - Questions appear in order with their section.
  - Answers are kept exactly as written.
  - The latest submission is the main answer, and an older review stays with its own attempt.
  - Unanswered and awaiting-review questions are counted, and the report says "INCOMPLETE".
  - Drafts are never used.
  - Private guidance appears only when selected.
  - Image names map to attempts, and missing images are named.
  - No IDs, emails or links appear.
  - Building the report changes no data.
  - The ZIP is valid (also checked with `unzip -t`).
- **Glossary:**
  - All existing definitions are seeded as defaults.
  - Seeding again never resets an edit.
  - Empty entries, duplicates and conflicting alternative forms are rejected.
  - Matching is whole-word, ignores capitals, prefers the longest phrase, uses alternative forms, and finds every occurrence.
  - Inactive entries are skipped.
  - HTML-like text stays plain text.
  - Triggers are buttons (`type="button"`), so they never submit a form.
  - Triggers are not added to answer fields, uploads, reviewer views or exports.
  - Every change action checks the reviewer role on the server.

Signed out: `/api/review/export` returns 401, and `/study/review/glossary` redirects to sign-in.

### Export manual checks (David)

1. Review queue → "Export assessment for course planning". The summary changes as you tick the options.
2. Download the Markdown report. Check that:
   - questions are in order and answers match word for word;
   - "Support used", unclear words, dates, outcomes, reviewer name and feedback are correct;
   - earlier attempts are under "Earlier attempts — history only", each with its own review;
   - the status line reads "INCOMPLETE" if anything is unanswered or awaiting review.
3. Tick "Include attached images". The ZIP contains `report.md`, `manifest.csv` and `images/…`. The image links in the report open the files.
4. Tick private guidance. Each question gains "Private reviewer guidance — not learner-facing course content". Untick it, and the section is gone.
5. Afterwards, the queue count, review statuses, and Lauren's "New feedback" markers are unchanged.
6. As Lauren, open `/study/review/export` and `/api/review/export`. Neither gives access.

### Glossary manual checks (after applying migration 0005)

As **David**:

1. The sidebar has "Glossary" (manage). It lists every existing definition marked "Default".
2. Search for "bacteria". The Bacterium entry appears (matched by its alternative form).
3. Edit "Cell" and change the definition. The preview shows the popover. Try to leave the page before saving; the browser warns you. Save; a confirmation appears, and the entry shows "Default, edited", who changed it and when.
4. Add "Tissue" with the alternative form "tissues". Try adding "cells" as an alternative form of a new word; it is refused with a clear message.
5. Deactivate an entry, then activate it again. Use "Restore default…" on Cell, confirm, and check the original wording returns.

As **Lauren**:

6. Open Section A. Every "cell"/"cells"/"organism" in the reading is dotted-underlined. Tap one on a phone: the popover shows the word and David's new definition, and "Close" or tapping elsewhere dismisses it. With a keyboard: Tab to a word, press Enter, then Escape. With a mouse: hovering shows it, and clicking keeps it open.
7. On the assessment page, words in the questions and instructions have popovers. The answer boxes do not. Tapping a word never submits the answer.
8. A deactivated word is no longer underlined after reloading. David's edits appear after a normal reload, with no redeploy.
9. Lauren's submitted answers and the export contain no glossary markup.

### Export image check (round 6)

Finding: all five stored photos are genuine PNG files. Rebuilding the export from them gives `.png` paths that match the bytes in the ZIP, the manifest and the report, and the consistency check passes. The `.jpg` names appeared after extraction, most likely because the upload tool converted or renamed them.

1. Download the export with "Include attached images".
2. Extract the ZIP with the system unzipper (do not upload it anywhere first).
3. Open `report.md` in a Markdown viewer and click each "Photo N" link. Every link opens the image.
4. Every row in `manifest.csv` with status `included` names a file that exists under `images/`, and its extension matches the `format` column.
5. On macOS, run `file images/*` in the extracted folder. Each file's real type matches its extension.

## Round 7: sidebar navigation

Automated (`tests/navigation.test.ts`):

- The exact hierarchy is shown to the reviewer.
- Learners and accounts with no role see only Student Dashboard, Glossary and Settings.
- The Glossary Editor is still available to the existing reviewer.
- Every destination page exists.
- The Math and Chemistry placeholders say "Coming soon".
- The most specific page is highlighted, and its groups open.
- The badges stay on Progress and Review Queue.
- The expand/collapse controls have the right accessibility labels.
- The old flat menu is removed.

Signed out, all 12 existing and new URLs redirect to sign-in, so none returns 404.

There is no separate administrator account. The Administrator Dashboard group appears for the existing reviewer role, because that role is what the Glossary Editor already requires.

As **Lauren**:

1. The sidebar shows Student Dashboard (expanded) → COURSES → Biology (expanded) with Course Map, Introductory Unit, Resources, Library (Later) and Progress, then Math (Coming soon) and Chemistry (Coming soon). Glossary and Settings are at the top level. There is no Coach or Administrator group.
2. Click "Student Dashboard". It opens the dashboard. The separate chevron beside it collapses and expands the group without leaving the page.
3. Collapse Biology, then open a lesson from the dashboard. Biology reopens, and "Introductory Unit" is highlighted.
4. Math and Chemistry open simple "Coming soon" pages.
5. The Progress badge still shows new reviews.
6. Type an unsaved answer in the assessment, then collapse and expand groups. The answer stays.
7. Using only the keyboard, Tab to each chevron and press Enter or Space. The group toggles, and the screen reader announces "expanded" or "collapsed".
8. On a phone, open the menu. It has the same hierarchy, and tapping the chevrons works.

As **David**:

9. The sidebar also shows Coach Dashboard → Review Queue (with the pending count) and Administrator Dashboard → Glossary Editor. There is only one "Glossary" link (for reading).
10. The Review Queue and the Glossary Editor open and work as before. On the Glossary Editor page, only "Glossary Editor" is highlighted, not "Review Queue".
11. Old bookmarks (`/study/course`, `/study/review`, `/study/review/glossary`, and so on) still open the same pages.

## Round 8: revising answers and reply threads (2026-12-01)

Automated: `npm test` (118 tests). `tests/attempts.test.ts` covers the previous answer and pre-fill, choosing between a draft and a submission, and small edits showing as small diff marks. `tests/replies.test.ts` covers validation, access, attribution, the migration's safeguards, a reply not touching attempts, reviews, queue or progress, replies at every status, unread indicators in both directions, safe rendering, no marking-guidance leak, and the export.

**Before testing replies, apply migration `supabase/migrations/0007_answer_replies.sql`** in the Supabase SQL editor. It is additive only. Until it is applied, reply threads are hidden and every other page works as before.

### Revising an answer (Lauren)

1. Open Question 9. Above each of the A, B and C boxes there is a dashed panel, **"Your previous answer"**, showing attempt 2. Each box below it is pre-filled with the same text. A line explains that the panel is for reference and the boxes are what she will submit.
2. Open a question she has never answered. There is no "Your previous answer" panel.
3. Change one word in part C only. Wait for "Draft saved", then reload. A yellow notice says the saved draft differs from the submitted answer, the boxes are hidden, and Save and Submit are disabled. Choose "Continue my saved draft": the edited word is there. Reload and choose "Start from my submitted answer": the boxes show attempt 2 again.
4. Clear all three boxes, wait for "Draft saved", then reload. The same notice appears, so blank boxes never silently replace her answer.
5. On a phone, the panel and box stack, and long text wraps.

### Reviewer diff after a small correction (use a test learner, or Lauren only if a real new attempt is wanted)

6. Make a one-word correction to part C and submit. In David's review page, part C shows only that word as deleted (red, struck through) and added (green). Parts A and B show no marks. The existing legend is shown.

### Reply threads

As **Lauren**:

7. Under each question's answer and review there is a separate purple box, **"Reply to feedback"**, apart from the answer box. It is there on reviewed (including Clear), awaiting-review and never-answered questions.
8. On Question 9 (Clear), send "Yes, I understand.\nThank you." The message appears with "You", the date and time, "about attempt 2", and the line break kept. Check that **no new attempt** appears, the status still says Clear, and the dashboard progress counts are unchanged.
9. Try sending an empty reply ("Write a reply before sending."), then a reply over 4,000 characters (the counter turns red and Send is disabled).
10. Send `<b>bold</b>`. It shows as plain text, not bold.

As **David**:

11. The Dashboard has a separate purple **Replies** panel ("1 new reply from Lauren"). The "Awaiting review" panel and the sidebar Review Queue count are **unchanged** by the reply.
12. The Review queue page has a "Replies (1 new)" link. The Awaiting review and Reviewed lists and counts are unchanged.
13. Open Replies, or open Q9's review page. The thread box shows "1 new reply". Open it: Lauren's message is shown, and after a refresh the "new" indicators are gone (thread, dashboard, queue link).
14. Reply "Great!". No review is recorded, and the outcome stays Clear. The private marking guidance stays only in its own amber section.
15. On the Replies page, start a thread on a question Lauren has not answered yet.

As **Lauren** again:

16. The dashboard has a separate **Replies** panel ("New replies from David") linking to the question. The question shows a "New reply" badge, and the thread shows "1 new reply". Open the thread, then refresh: the indicators clear. The sidebar and review badges are unchanged.
17. A sent reply has no edit or delete control.

Export (David):

18. Export as Markdown. Under Question 9, after the answer and review, there is a section headed "Reply thread — conversation only, not part of the submitted answer or its review", listing the messages with names, times and quoted text. With "neutral label", Lauren's messages are labelled "Learner A". After exporting, the reply indicators are unchanged.

Access:

19. A signed-in account with no role, or another learner, cannot see Lauren's threads. The server refuses access, and the database has no browser access to the reply tables.

## Round 9: "Messages" wording, menu links and red dot (2026-12-02)

Automated: `npm test` (131 tests). `tests/messages.test.ts` covers the wording, menu positions and visibility, highlighting, the red dot and its text alternative, own-only counts, the Review Queue button, and unchanged queue counts. Needs migration 0007 applied (see Round 8).

As **Lauren**:

1. The sidebar shows Student Dashboard → **Messages** → COURSES → Biology … There is no Coach group, and no other Messages link.
2. With no unread messages, there is no red dot beside Messages.
3. Click Messages. The new **Messages** page (`/study/messages`) opens with Messages highlighted. It lists all 12 questions, each with its "Reply to feedback" box and an "Open the question" link.
4. On a phone, open the menu: Messages is in the same place and opens with a tap. With the keyboard, Tab to Messages and press Enter.

As **David**:

5. The sidebar shows Coach Dashboard → **Messages** → Review Queue. There is no Messages link under Student Dashboard.
6. The Review Queue page shows an outlined **Messages** button (not a plain link). With no unread messages there is no red dot or number.
7. Click the sidebar Messages link: the Messages page opens (same URL as before, `/study/review/replies`), and Messages is highlighted, not Review Queue. Its title says "Messages".
8. Send Lauren a message on Q9.

As **Lauren**:

9. After a refresh, a **red dot** is to the left of Messages in the sidebar (desktop and phone menu). Q9 shows a "New message" badge, and the dashboard panel is headed "Messages" and says "1 new message from David".
10. With a screen reader (VoiceOver: Cmd+F5), focus the Messages link. It reads "Messages, New messages: 1 unread".
11. Open the Q9 thread (on the Messages page or inside the question). After a moment, or a refresh, the red dot disappears.
12. Reply. David's dot is not affected on Lauren's screen, and her own dot does not come back.

As **David**:

13. The red dot is beside Messages in the sidebar. The Review Queue page's Messages button shows the red dot and a "1". The **Review Queue badge count and the Awaiting review count are the same as before** the message.
14. Open the thread. After a refresh, both dots are gone.
15. Lauren's dot and David's dot never show each other's unread messages. Lauren reading her messages does not clear David's dot.

## Round 10: Placement Test phase A — format, importer, migration 0008 (branch only)

Automated: `npm test` (150 tests). `tests/placement.test.ts` covers:
- the file format and every validation rule;
- private fields refused outside `private`;
- the split into learner-visible rows and private keys;
- content hashing;
- the import plan (new, new version, unchanged, refused, never deleted);
- the branch-only target check;
- importer safety;
- the migration's safeguards;
- no app code reading `placement_answer_keys`;
- the git-ignore rule.

Manual (owner), **on the `placement-test-dev` branch only**:

1. In the branch's SQL editor, run `supabase/migrations/0008_placement_test.sql`. Re-running it is safe.
2. In `.env.development.local`, add `PLACEMENT_IMPORT_ALLOWED_HOST=` followed by the branch host. This is the host part of the branch URL, with no `https://`.
3. Run `npm run placement:import -- scripts/placement/sample/placement-ch01.sample.json --allow-sample`. Expect "DRY RUN against <branch host>", "✔ … valid, chapter 1, 2 question(s)", both questions "new", and "Nothing was written".
4. Run the same command with `--apply` added. It must refuse: "sample files are never applied".
5. Temporarily set `PLACEMENT_IMPORT_ALLOWED_HOST` to the production host (`oupvhcgrklbedjixxjwv.supabase.co`) and run step 3 again. It must refuse with "production database". Then set it back.
6. Copy the sample to `content-private/placement/placement-ch01.json` and break it: move `"correctOptionId"` out of `"private"`, or set it to `"z"`. The dry run lists the problem and writes nothing. Delete the copy afterwards.
7. The site still works as before on the branch: the introductory assessment still asks for support used, and an introductory answer still cannot be submitted without it.
8. When real chapter content is ready: put it in `content-private/placement/`, dry-run it, read the report, then apply. Apply the same file again: everything is "unchanged".

**Before migration 0008 ever goes to production: back up production first** (Supabase dashboard → Database → Backups, or a `pg_dump`), and confirm the backup completed.

## Round 11: Placement Test phase B — branch only (2026-12-02)

Automated: `npm test` (162 tests). `tests/placement.test.ts` covers:
- the v2 format, including tiers, types, skills, `syllabus_ref`, images, credits and private fields;
- import rows and hashing;
- the import plan and importer safety;
- migration 0008 and the reset script;
- answers, including "I don't know" on every type;
- the section headings;
- release and reopen logic;
- what Lauren can see;
- privacy of keys and labels;
- "Confirm all that match";
- summaries, the export columns, test accounts and the menu.

### Set-up (owner, branch only — never production)

1. Confirm you are in the **placement-test-dev** branch's SQL editor, then run `supabase/maintenance/branch-only-reset-0008.sql`. Expect the final list to show no `placement_*` tables. If it says "STOPPED", nothing changed. Tell Claude.
2. In the same branch SQL editor, run `supabase/migrations/0008_placement_test.sql`.
3. Run `npm run placement:import -- scripts/placement/sample/placement-ch07.sample.json --allow-sample`. Expect: valid, 2 questions, 2 images, both "new", "Nothing was written".
4. To try the screens, copy the sample to `content-private/placement/placement-ch07.json`, together with its `images/` folder. In the copy, set `"sample": false` and remove "[Sample]" if you like. Dry-run it, then run it with `--apply`. **These rows are permanent on the branch**: later real Chapter 7 content will need higher versions. Prefer real Chapter 7 content when you have it.

### As the test learner (local, branch)

5. The sidebar shows Student Dashboard → Messages → **Placement Test** → COURSES. Placement Test opens 21 chapters. Chapters without questions say "Not available yet".
6. Chapter 7 shows "Quick questions" and "Thinking it through" headings, and **no tier, skill or syllabus labels**. Pictures show with their credits ("Original diagram"; title · source · licence).
7. Choose an option. It saves at once. Type in the written box: "Saved …" appears. Tick "I don't know": the box clears and greys out.
8. Press "Submit chapter" with one question unanswered. The warning lists it. Answer it, then submit. The status becomes "Submitted · results not released yet", the answers are locked, and **no result is shown**.
9. The Progress badge, the dashboard and the Progress page show **nothing new** for placement answers.
10. Send "Message David" on a question. It reaches David.

### As the test reviewer

11. The sidebar shows Coach Dashboard → Messages → **Placement Results** → Review Queue. The Review Queue lists the placement answers as "Placement · Ch 7 · Q1" (and so on), with a **Test account** label if the learner is flagged.
12. Placement Results → Chapter 7: tier, type, skill, syllabus and first-principles labels; the private key; the "Matches the key" hint; and counts with correct, incorrect and "I don't know" kept separate.
13. "Confirm all that match the key" asks for confirmation, then records only matching multiple-choice answers as Correct. A mismatch, or an "I don't know", stays "to review".
14. Open "Review this answer" for a mismatch. The outcomes are Correct / Incorrect / Didn't know, and the box says **"Private note — Lauren never sees this"**. Save with a note.
15. "Release results" warns about unreviewed answers. Release.
16. As the learner: each multiple-choice question shows only "You answered: right", "You answered: wrong" or "You didn't know", **never the correct option**. Written questions show only the outcome label, and **never your note**, model answer, key points or teaching note.
17. As the reviewer: "Withdraw results". As the learner: the results disappear. As the reviewer: "Reopen chapter". As the learner: the answers can be edited and submitted again.
18. Export (Markdown and ZIP): the "Placement Test" section has the per-question columns, including the teaching note marked private. The ZIP contains `placement.csv`. A learner flagged as a test account is not exported.

### Test accounts on production (later, after a production backup)

19. In the production Clerk instance, set `"testAccount": true` (alongside `"role"`) in the **public** metadata of the two production test users. Their answers then carry a "Test account" label in the queue and are left out of exports and placement summaries.

### Round 11b: enlarging placement pictures (branch)

1. On Placement Test → Chapter 1, each picture has an "Enlarge" badge. Click (or tap) a diagram, such as the arthropods diagram on q20. A viewer opens over the page, with the picture fitted to the screen and noticeably sharper than on the page.
2. Choose "Actual size". The picture shows at its original pixel size (for example 1935 px wide), and you can scroll sideways. Choose "Fit to screen" to return.
3. "Open in new tab" opens the original file. Browser zoom works there.
4. The viewer closes with Close, the Esc key, or a click on the dark area around it.
5. On a multiple-choice question with option pictures, enlarging an option's picture does **not** select that option.
6. Keyboard only: Tab to a picture, press Enter, and the viewer opens with focus on Close. Esc closes it, and focus returns to the page.
7. On a phone: tap to open, pinch-zoom inside the viewer, and Close.
8. The same works on David's Placement Results and placement review pages.

## Round 12: placement results released per question (branch only, 2026-12-02)

Automated: `npm test` (171 tests). The new tests cover:
- the per-question release rule;
- withdraw and "show again" (the latest event wins);
- migration 0009's safeguards;
- reviewer-only, append-only actions, with the chapter release control removed;
- the Placement Test red dot.

The existing privacy tests still pass unchanged in strictness: no correct option, key fields or private notes reach Lauren.

**Before testing:** in the **placement-test-dev** SQL editor, run `supabase/migrations/0009_placement_result_visibility.sql`. Until you do, results still appear per question, but "Withdraw result" says it needs migration 0009.

Manual checks:

1. **Confirm one multiple-choice answer.** As the test reviewer: Placement Results → Chapter 1 → open "Review this answer" on one multiple-choice question → choose Correct (or Incorrect) → Save. As the test learner, reload Placement Test:
   - the menu item has a red dot;
   - Chapter 1 shows "1 new result" and "Submitted · 1 of 36 results available";
   - that question shows "You answered: right" (or "wrong") and a "New" label, and **no correct option** anywhere.

   Open the chapter, then reload: the dot and the "New" labels are gone.
2. **"Confirm all that match the key".** Each matching answer shows "You answered: right" for the learner straight away. Mismatches and "I don't know" answers stay hidden until reviewed one by one.
3. **Mark one written answer.** Save Developing with a private note. The learner sees only "Developing" on that question, and **never the note**, the model answer, key points, misconceptions, descriptors or teaching note.
4. **Withdraw one.** As the reviewer, press "Withdraw result" on a visible result and confirm. Its status changes to "Withdrawn — hidden". As the learner, reload: that result has gone, and the chapter count drops by one. As the reviewer, press "Show result again", or save a new review: it reappears.
5. **Correct option never shown.** As the learner, check several multiple-choice results, including a wrong one. Only "You answered: right / wrong" or "You didn't know" is shown; the right option is never marked or named.
6. **Answers stay locked** after submission. If the reviewer reopens the chapter, its results are hidden until the learner submits again.
7. **No chapter "Release results" button** remains on Placement Results. The export's "Visible to learner" column and `visible_to_learner` CSV column match what the learner sees.

## Round 13: new items clearly labelled (branch, 2026-12-02)

Every "new" item now has the same red **New** label (with text) and a red outline. It stays marked for the visit in which it is first seen, even after it is recorded as read. How items become read is unchanged.

As the **test learner**, after the reviewer acts:
1. **Message from David.** The Messages dot shows. Open the question, Messages, or Placement Test. The thread opens by itself, the new message is outlined with "New message", and the question header shows "New message".
2. **New feedback on an introductory question.** The question shows "New feedback" in its header, and its review panel is outlined with "New feedback". On the Progress page, the table row and the feedback panel are both labelled.
3. **New placement result.** The Placement Test dot shows. The chapter opens with "N new results", and the question card is outlined with "New result".

As the **test reviewer**, after the learner acts:
4. **New or revised answer.** In the Review Queue, the awaiting item is outlined and labelled "New answer" (or "Revised answer · attempt N"). Its review page says "New answer — not reviewed yet". The label clears once you save a review.
5. **Placement answers.** Each chapter header on Placement Results shows "N new answers to review", and each unreviewed question is outlined and labelled "New answer — to review".
6. **Message from the learner.** The thread opens by itself with the new message outlined. Messages → "Placement Test" lists "N new messages".
7. Reload after reading: the labels for items you have read are gone. Review queue and dashboard counts are unchanged.

## Round 14: renamed outcome labels and Lauren's messages (branch, 2026-12-02)

Display text only. Stored values (`clear`, `developing`, `revisit`, `not_assessed`), colours, the JSON field names (`descriptors.clear` / `developing` / `revisit`) and behaviour are unchanged. Earlier rounds above keep the old words, because they record what was tested at the time. Old → new: Clear → **Correct**; Developing → **Incomplete, needs more**; Revisit → **Restudy needed**; Not assessed → **Not graded, not applicable**. "Submitted — awaiting review" is unchanged.

Automated: `npm test` (179 tests). `tests/outcome-labels.test.ts` covers:
- one source for the labels;
- colours unchanged, and a text label on every status;
- Lauren's exact messages, where they appear and where they don't;
- no outcome label leaking into the multiple-choice wording;
- the export wording, with placement counts made by category;
- no old display words left in the app.

Manual checks:
1. **Grade one answer of each outcome.** As the test reviewer, the grading form shows Correct, Incomplete, needs more, Restudy needed, and Not graded, not applicable. Save one introductory answer with each. Confirm the label on the review page, the Review Queue ("Reviewed: …") and the dashboard counts.
2. **Lauren's label and message.** As the test learner, on each of those questions (assessment page and Progress, both the panel and the table row), check the label, plus exactly:
   - Correct: "This answer was correctly answered."
   - Incomplete, needs more: "Review your answer and see what additional information you can add."
   - Restudy needed: "You will need to restudy this section."
   - Not graded, not applicable: "This answer was not graded."
3. **Placement written answer.** Grade one placement written answer. The learner sees the label and message, and never David's private note or any key field. Multiple-choice results still read "You answered: right / wrong" or "You didn't know", with no correct option.
4. **Colours and text.** Correct is green, Incomplete is yellow, Incorrect is orange, Not graded is grey, and Awaiting review is a blue dashed outline. Each shows its words, not just a colour.
5. **Private descriptors.** On Placement Results and a placement review page, the private descriptors appear under "Correct:", "Incomplete, needs more:" and "Restudy needed:".
6. **Export wording.** Download the export. "Review outcome:" lines and the placement "Result" column use the new words. The placement counts line is still correct; a written "Correct" is not counted as a multiple-choice correct.

## Round 15: export improvements (branch, 2026-12-02)

Automated: `npm test` (184 tests). The tests cover:
- the Question column (prompt, parts, options and picture descriptions);
- the private columns;
- the multiple-choice and written counts;
- the header warnings;
- test-account handling in the route and form;
- the CSV columns.

Manual checks (as the test reviewer):
1. **Export page.** A **Learner** picker offers real learners only. If a learner is flagged as a test account (Clerk public metadata `"testAccount": true`), it appears only after ticking **"Export a test account (for testing only…)"**. Your dev test learner is **not** flagged yet; until it is, it is exported as an ordinary learner.
2. **Download the Markdown report.**
   - The top says **"PRIVATE — REVIEWER ONLY … Do not share it with the learner."**
   - The header line reads "Private reviewer guidance for the introductory questions: not included" (or "included").
   - The next line says the **Placement Test section includes private reviewer guidance** and must not be shared.
   - There is no line saying "Private reviewer guidance included: no".
3. **Placement Test section.**
   - The bold warning is at the top.
   - The headline and per-chapter counts are split into "Multiple choice (N): … correct · … incorrect · … I don't know" and "Written (N): … Correct · … Incomplete, needs more · … Restudy needed · … Not graded, not applicable · … I don't know · … not yet reviewed".
4. **Each chapter table.**
   - **ID** and **Question** columns. The question includes parts, options and "[Picture: …]" descriptions.
   - Columns headed "Private reviewer guidance: correct option / model answer / key points / teaching note". The correct option is filled for multiple choice only.
5. **ZIP.** `placement.csv` has `question`, `correct_option_private`, `model_answer_private`, `key_points_private` and `teaching_note_private` columns.
6. **Test account on purpose.** After flagging a test learner in Clerk, the export page offers it only after ticking the test-account option. Its report starts with "TEST ACCOUNT — not a real learner", and the learner line says "(TEST ACCOUNT)". Without that option, the export refuses it.

## Round 16: production release test script (plan only, 2026-12-02)

The production test script, using the test reviewer and test learner only and never Lauren's account, is in `RELEASE-PLAN.md`, section 6. It starts and ends by checking that Lauren's attempt, review and message counts are unchanged. Nothing has been run against production.

## Round 17: per-learner chapter visibility, override marker, production import mode (branch, 2026-12-02)

Automated: `npm test` (193 tests). The new tests cover:
- the 0010 safeguards and the visibility rule;
- server-side refusal for hidden chapters (saving, submitting, messaging);
- the hidden Placement Test menu item;
- David's per-learner switch;
- the override marker (both directions; none for agreement, "I don't know", written or unreviewed answers; count; CSV);
- the production mode's pure checks and refusal rules.

The production mode was **never run against production**. It was checked only for its refusals (no settings file; samples), which stop before any network contact.

**Set-up:** in the **placement-test-dev** SQL editor, run `begin;`, then all of `supabase/migrations/0010_placement_chapter_visibility.sql`, then `commit;`. Until then, every chapter is hidden from every learner on the branch (hidden is the default).

Manual checks (branch):
1. **Test learner, nothing open.** The sidebar has **no Placement Test** item, and `/study/placement` says no chapters are open.
2. **Test reviewer, the switch.** Placement Results → Chapter 1 shows "Hidden from <test learner>". Press **Make visible to <test learner>** and confirm. The badge turns "Visible to <test learner>".
3. **Test learner, after the switch.** Reload. The Placement Test item is back, only Chapter 1 is listed, and the earlier answers and results are still there.
4. **Hide again.** As the reviewer, "Hide from <test learner>". As the learner, the chapter and the menu item disappear. Answers and reviews are kept, and are back when it is made visible again.
5. **Override marker.** As the reviewer, open a multiple-choice answer that does **not** match the key and grade it Correct, or grade a matching one Incorrect. Export (test account ticked): the Result cell says "… — Overridden by David (key: …)", the multiple-choice line counts it, and `placement.csv` has `overridden_by_david`.
6. **Production importer refusals (safe; no production contact).** In your Terminal, without a `.env.production-import.local` file, `npm run placement:import -- content-private/placement/placement-ch01.json --target=production` refuses with "NEXT_PUBLIC_SUPABASE_URL is missing…". With `--allow-sample` it refuses samples.

The production steps are in `RELEASE-PLAN.md`, section 6 (one release session after one backup).

## Round 18: placement answers submitted one at a time (branch, test accounts only, 2026-12-02)

A. **Answers reach the reviewer one at a time.**
1. **Test learner.** Placement Test → Chapter 1. Each question has a **Submit answer** button. Type an answer but do **not** submit it.
2. **Test reviewer.** The Review Queue has **no** item for that question (drafts are private).
3. **Test learner.** Press **Submit answer**, then **Yes, submit**. The question shows **Answer submitted**, its box is locked, and the chapter header reads "In progress · 1 of 36 submitted".
4. **Test reviewer.** Reload the Review Queue. The answer appears as **New answer** at once, without "Submit chapter". Placement Results → Chapter 1 shows "1 of 36 submitted". Unanswered questions show **Not answered**, and the export works for the partly answered chapter.
5. **Test reviewer.** **Reopen chapter** is available, even though the chapter was not submitted. Press it. As the learner, that answer can be edited and submitted again.
6. **Submit chapter (optional)** still works as a last step and locks everything.

B. **A graded answer shows at once** (same round, test accounts only):
7. **Test reviewer.** Grade the one submitted answer (for example Correct), with the chapter **not** submitted and other answers ungraded.
8. **Test learner.** Reload. That question shows its result straight away with **New result**, the menu has the red dot, and the header shows "… · 1 result available". Ungraded and unsubmitted questions show no result.
9. **Test reviewer.** Press **Withdraw result**. As the learner, the result disappears. **Show result again** brings it back.
10. The learner never sees the correct option, model answer, key points, descriptors, teaching note or private note.
11. **Export (test account ticked).** "Results visible to the learner" counts that answer, and drops it while it is withdrawn.
12. **Hidden chapter.** "Hide from <test learner>": the result is no longer shown to her.

## Round 19: Placement tracking — To review / Graded / Not answered / Replies, Mark as read (branch, test accounts only, 2026-12-02)

**Set-up:** in the **placement-test-dev** SQL editor, run `begin;`, then all of `supabase/migrations/0011_read_marks.sql`, then `commit;`. Then in Terminal: stop the dev server, `rm -rf .next/dev`, `npm run dev`, and hard-reload each tab. (Without 0011, pages still load, but Mark as read says it needs migration 0011.)

Use only the test reviewer and the test learner. On Placement Results, pick the test learner with the **Learner** buttons at the top.

1. **Order.** As the test learner, submit three answers one at a time (for example Q5, then Q2, then Q9). As the test reviewer: **To review 3 · 3 new**, listed Q5, Q2, Q9 (the order she submitted them, oldest first), each with **New answer** and a red edge.
2. **New persists.** Click around, open an answer, reload, sign out and back in. All three are still **New**. The menu shows a number on **Placement Results**.
3. **Mark as read.** Press **Mark as read** on Q5: its label goes, the others stay. Press **Mark as unread**: it is new again. Press **Mark all as read**: none are new and the menu number goes.
4. **Graded list.** Grade Q2 (Correct). It leaves **To review** and appears only under **Graded** (counts change: To review 2, Graded 1). Filters show counts (All 1, Correct 1 …). Change the grade or **Withdraw result** from Graded: it stays in Graded and **Withdrawn** counts it.
5. **List memory.** Choose Graded → Correct → "Recently graded first", go to the Review queue, then back via the menu: the same list, filter and sort are shown.
6. **Not answered.** Shows how many of the questions she has not submitted, by chapter (drafts are not counted as submitted).
7. **Back to To review.** Press **Reopen chapter** on the chapter: the graded answer returns to **To review**, marked "Reopened after grading". As the learner, change and submit it again: it shows as attempt 2 in To review.
8. **Replies.** As the learner, send a message on a question. As the reviewer, the **Replies 1** tab lists it with **New reply**, and the Messages dot is on. Opening the thread does **not** clear it; **Mark message as read** does. A new message from her makes it new again.
9. **Shared Review queue.** It shows a "Placement Test: To review N · Graded N" line with a link. Introductory answers are listed as before.
10. **Learner side.** As the test learner, each question shows **Not answered**, **Submitted, waiting for David** or **Graded**. After a grade: **New result** in bold with a red edge, and the menu dot. Opening the chapter, reloading or signing in again does not clear it; **Mark as read** (or **Mark all as read**) does. Filters **All / New / Graded / Waiting** show counts. A re-grade by David makes it **New** again.
11. **Privacy.** The learner never sees the correct option, model answer, key points, descriptors, teaching note or David's note. Withdrawn or hidden-chapter results never appear.

## Round 20: no signed-in home page; profile menu in the header (local, test accounts only, 2026-12-02)

**Set-up:** Terminal: stop the dev server, `rm -rf .next/dev`, `npm run dev`. Use a private browser window for each account.

1. **Signed out.** Open `http://localhost:3000/`. The home page shows "Private study space … Biology study" with **Sign in** and **Create account**.
2. **Test learner sign-in.** Sign in from the home page. You land on the **Dashboard** (`/study`), not on the home page. There is no "Continue studying" page.
3. **Signed-in learner opens the home page.** Type `http://localhost:3000/` in the address bar. You are sent straight to `/study`.
4. **Test reviewer.** Sign in (another private window). You land on the **Review queue** (`/study/review`). Typing `/` sends you there again.
5. **Profile menu.** In the dashboard header, top right (next to the text-size buttons), the avatar opens a menu with **Manage account** and **Sign out**. Manage account opens Clerk's account page (name, photo, email, password, security). Sign out returns to the signed-out home page.
6. **Consent unchanged.** As the test learner, **Settings** still shows the sharing and AI choices, as before.
7. **Navigation unchanged.** The learner and reviewer sidebars show the same items as before.
