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
