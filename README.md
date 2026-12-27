# Biology study

A private Next.js study site for one student. Clerk keeps the study desk signed in. Supabase is ready for chat history and, later, textbook excerpts. The tutor streams answers through the Vercel AI SDK.

## Project structure

```text
src/proxy.ts                         Clerk session middleware
src/app/layout.tsx                   Clerk provider and theme
src/app/page.tsx                     Signed-out welcome
src/app/sign-in, src/app/sign-up     Clerk screens
src/app/study                        Protected study desk and sidebar
src/app/api/chat/route.ts            Streaming tutor route
src/components/tutor-chat.tsx        Chat UI
src/lib/ai/tutor.ts                  Tutor persona and model id
src/lib/ai/retrieval.ts              Retrieval step, empty until materials exist
src/lib/chat/persist.ts              Saves chats when Supabase is configured
src/lib/supabase/server.ts           Service-role Supabase client
supabase/migrations                  Tables for chats and future documents
```

## 1. Run the app locally

Clerk is already initialized in this project. Development keys are in `.env.local`, which is gitignored.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and you will land on `/study`.

This Clerk application is unclaimed. When you want it on your own Clerk account, run this in the project folder and finish the browser login:

```bash
npx clerk@latest auth login
```

## 2. Connect Supabase

Create a Supabase project, or add the Supabase integration from the Vercel Marketplace:

```bash
npx vercel integration add supabase
npx vercel env pull .env.local --yes
```

The app reads `NEXT_PUBLIC_SUPABASE_URL` (or `SUPABASE_URL`) and `SUPABASE_SERVICE_ROLE_KEY`. Put those names in `.env.local` if the integration uses different ones. Do not expose the service role key to the browser.

Then run `supabase/migrations/0001_study_foundation.sql` in the Supabase SQL editor. Chat messages start saving on the next tutor reply. Until those variables exist, the tutor still answers and simply skips saving.

The tables use row level security with no public policies. The server uses the service role and only writes rows for the signed-in Clerk user id.

## 3. AI tutor (deferred)

AI features are **Deferred — awaiting explicit authorization**. They are disabled in code (`src/lib/ai/feature.ts`), so no AI keys are needed and no AI calls are made. The notes below apply only once AI is authorized.

### Connect the tutor model (when authorized)

The chat route calls the Vercel AI Gateway. The default model is `google/gemini-3.8-flash`. Set `AI_TUTOR_MODEL` to another `provider/model` id, such as `openai/gpt-5.4-mini`, to switch.

On Vercel, link the project and enable AI Gateway. Deployed apps authenticate with OIDC automatically. Locally, pull a token:

```bash
npx vercel link
npx vercel env pull .env.local --yes
```

Re-pull when local AI requests start failing. The local token expires after about a day. A static `AI_GATEWAY_API_KEY` also works if you create one in the Vercel AI Gateway settings.

## 4. Deploy

```bash
npx vercel
```

Add the same Clerk and Supabase variables to the Vercel project for Production and Preview. After you have a domain, claim the Clerk app and follow `npx clerk@latest deploy` for production keys.

## Adding textbooks later

The chat route already calls `retrieveStudyContext` in `src/lib/ai/retrieval.ts` and appends whatever it returns to the tutor instructions. That function returns an empty list today.

When materials exist:

1. Store files and split them into `documents` and `document_chunks`.
2. Choose an embedding model and add the commented `vector` column in the migration.
3. Replace the body of `retrieveStudyContext` so it embeds the question and returns the nearest chunks for that Clerk user.

The chat component and `/api/chat` route can stay as they are.

## Lessons written outside the app

Lessons and lesson plans can be added as JSON, by pasting them at `/study/review/lessons` or through the API at `/api/v1`. They are saved as drafts. An Administrator opens a lesson there and publishes it, and approved students then read it at `/study/lessons`. Saving needs migrations `0012_lesson_drafts.sql` and `0013_lesson_sites.sql`; publishing needs `0015_published_lessons.sql`; sending lesson answers for grading needs `0016_lesson_answers.sql`; Live Coaches need `0017_live_coach.sql`. Writing lessons in the editor at `/study/review/lessons`, with uploaded pictures, needs `0018_lesson_editor.sql`; email notifications need `0019_notifications.sql`; choosing subjects for each student needs `0020_student_subjects.sql`; several meanings for a word need `0021_word_meanings.sql`; examples, notes, pictures and origins in the glossary, and the lessons that teach a word, need `0022_glossary_details.sql`.

- `guides/lesson-instructions.md` tells another AI how to write a lesson, and lists the API requests.
- `guides/teachingpatterns.md` lists the Teaching Patterns, their React components and their props.
- A lesson can carry guidance for a Live Coach (someone the learner explains a topic to) in `private.coaching`. The student asks for a coach under the activity, and the site emails that person (see "Live Coach emails").
- Administrators can download both from the Lesson Drafts page.
- `guides/raw-lesson-material.md` is step 1 of how we make lessons with Gemini and Claude. It is written by hand and linked at the top of the same page. To add a step, add its file to `guides/` and to `LESSON_STEPS` in `src/lib/lessons/guide-files.ts`. This repository is public, so keep course text and personal details out of the steps.
- The first two are generated. After changing `src/content/teaching-patterns/schema.ts` or `src/lib/lessons/format.ts`, run `npm run lessons:guides`.

## Live Coach emails

A student can ask someone outside the site to listen to them in "Explain it to someone" and "Perform and report". Emails go through [Resend](https://resend.com) from the address in `src/site/site.ts`.

- `RESEND_API_KEY`: a Resend key that can only send. Production only.
- `LIVE_COACH_EMAILS`: `on`, or a list of addresses separated by commas for a test. Empty or `off` sends nothing and hides the feature.
- Nothing is sent outside production, whatever is set.

## Email notifications

The site emails people when something is waiting: messages, answers to grade, graded answers, Live Coach replies, new or revised lessons, and sign-ups. The rules are in `DECISIONS.md`, "Email notifications".

- `NOTIFICATION_EMAILS`: `on`, or a list of addresses separated by commas for a test. Empty or `off` sends nothing. It is separate from `LIVE_COACH_EMAILS`, and uses the same `RESEND_API_KEY`.
- A changed variable needs a new deployment.
- `vercel.json` runs the job every ten minutes as a private function. Runs are listed in Vercel under Observability, Schedules.
- To try it locally, run `runNotifications` against a local database. Outside production it sends nothing.
