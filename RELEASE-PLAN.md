# Production release plan — Placement Test, per-question results, chapter visibility, labels, export

**Status: PLAN ONLY.** Nothing here has been run against production. Every production step is done by the owner, after a backup. Updated 2026-12-02.

- **Production database:** Supabase project `oupvhcgrklbedjixxjwv` (`https://oupvhcgrklbedjixxjwv.supabase.co`).
- **Development branch:** `placement-test-dev` (`mmmkuyauhnismpxfrhhc`). All of this was built and tested there.

---

## 1. Migrations needed in production (one session, in this order)

| Order | File | What it adds | Deletes or rewrites data? |
|---|---|---|---|
| 1 | `0008_placement_test.sql` | Placement questions, private answer keys, chapter submissions, the chapter release table (history only), "who may act" checks, the private bucket `placement-images`, the import function, and the support-used rule for `pt-` questions | **No** |
| 2 | `0009_placement_result_visibility.sql` | Per-question result release / withdraw history | **No** |
| 3 | `0010_placement_chapter_visibility.sql` | Per-learner, per-chapter "visible to learner" history (hidden by default) | **No** |

No SQL is needed for:
- the export changes, including the "Overridden by David" marker;
- the renamed labels;
- the "new" labels;
- the importer's production mode.

**Why nothing is deleted or rewritten:**
- The files contain no `delete`, `truncate`, `drop table` or `update`. Tests enforce this.
- The `drop trigger if exists` and `drop constraint if exists` lines only remove the migrations' **own** triggers and the constraint they re-create, so each file can be re-run safely.
- `alter table question_attempts alter column assistance drop not null` relaxes a rule. No row changes.
- The new check (`assistance is not null or question_id like 'pt-%'`) is validated against existing rows. Every existing attempt has a support value, so it passes. If one did not, the whole transaction would roll back.
- The bucket statement only creates `placement-images`, or forces it back to private.
- **Locks:** the two `question_attempts` statements briefly lock a small table, for milliseconds. Run them at a quiet time.

### 1a. `0008_placement_test.sql` (word for word)

```sql
-- 0008: Placement Test — questions, private answer keys, chapter submissions,
-- result releases, and a private image bucket.
--
-- Additive. Creates new tables, functions, triggers and one private Storage
-- bucket. The only change to an existing table relaxes one rule on
-- question_attempts (section 7), guarded so the introductory assessment still
-- requires "support used". No existing row is changed or deleted.
--
-- Security model (same as 0001-0007): RLS is enabled with NO policies and
-- anon/authenticated privileges are revoked, so browser keys can read or write
-- nothing. All access goes through server code with the service role after
-- checking the Clerk identity and role. Triggers re-check who may act.
--
-- Answer keys live in their own table. Only the reviewer-only server module
-- src/lib/placement/answer-keys.ts reads it (enforced by tests). Questions and
-- keys are versioned permanent history; chapter submissions and releases are
-- append-only logs whose latest row is the current state.

-- 1. Questions (fields the learner may see, plus reviewer-only labels) ---------

create table if not exists public.placement_questions (
  question_id text not null check (question_id ~ '^pt-ch(0[1-9]|1[0-9]|2[01])-q[0-9]{2}$'),
  version integer not null check (version > 0),
  chapter integer not null check (chapter between 1 and 21),
  position integer not null check (position > 0),
  -- Reviewer-only labels (never sent to the learner's page):
  tier text not null check (tier in ('core', 'supplement')),
  skill text not null check (skill in ('recall', 'understanding', 'application', 'reasoning', 'data_handling', 'practical', 'vocabulary')),
  first_principles boolean not null,
  syllabus_ref text not null check (syllabus_ref ~ '^[0-9]{1,2}(\.[0-9]+){1,3}$'),
  -- Learner-visible content:
  type text not null check (type in ('definition', 'multiple_choice', 'written', 'first_principles', 'imagine_use')),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 4000),
  -- { "path": "ch07/<sha256>.jpg", "alt": "...", "credit": {...} | null }
  image jsonb check (image is null or (image ? 'path' and image ? 'alt')),
  -- multiple_choice only: [{ "id": "a", "text"?: "...", "image"?: {...} }]
  options jsonb,
  -- other types only, may be empty: [{ "id": "a", "label": "A", "prompt": "..." }]
  parts jsonb not null default '[]'::jsonb,
  allow_dont_know boolean not null default true,
  -- SHA-256 of the question, its key, credits and image contents.
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  imported_at timestamptz not null default now(),
  primary key (question_id, version),
  constraint placement_questions_chapter_matches_id check (substring(question_id from 6 for 2)::integer = chapter),
  constraint placement_questions_ref_matches_chapter check (split_part(syllabus_ref, '.', 1)::integer = chapter),
  constraint placement_questions_first_principles_type check (type <> 'first_principles' or first_principles),
  constraint placement_questions_options_by_type check (
    (type = 'multiple_choice' and jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6 and parts = '[]'::jsonb)
    or (type <> 'multiple_choice' and options is null)
  )
);
create index if not exists placement_questions_chapter_idx on public.placement_questions (chapter, position);

-- 2. Private answer keys (reviewer-only) -----------------------------------------

create table if not exists public.placement_answer_keys (
  question_id text not null,
  version integer not null,
  correct_option text check (correct_option ~ '^[a-f]$'),
  model_answer text not null check (char_length(btrim(model_answer)) > 0),
  key_points jsonb not null check (jsonb_typeof(key_points) = 'array' and jsonb_array_length(key_points) > 0),
  misconceptions jsonb not null default '[]'::jsonb check (jsonb_typeof(misconceptions) = 'array'),
  descriptors jsonb not null check (descriptors ?& array['clear', 'developing', 'revisit']),
  teaching_note text not null check (char_length(btrim(teaching_note)) > 0),
  imported_at timestamptz not null default now(),
  primary key (question_id, version),
  foreign key (question_id, version) references public.placement_questions (question_id, version)
);

-- 3. Chapter submissions: "submitted" by the learner, "reopened" by her reviewer.
-- The latest event decides whether the chapter's answers are locked.

create table if not exists public.placement_chapter_submissions (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null,
  chapter integer not null check (chapter between 1 and 21),
  event text not null check (event in ('submitted', 'reopened')),
  actor_clerk_user_id text not null,
  created_at timestamptz not null default now()
);
create index if not exists placement_chapter_submissions_user_idx
  on public.placement_chapter_submissions (clerk_user_id, chapter, created_at desc);

-- 4. Result releases: controlled by the reviewer, off until released.
-- Append-only: un-releasing adds a row with released = false.

create table if not exists public.placement_chapter_releases (
  id uuid primary key default gen_random_uuid(),
  learner_clerk_user_id text not null,
  chapter integer not null check (chapter between 1 and 21),
  released boolean not null,
  changed_by text not null,
  changed_at timestamptz not null default now()
);
create index if not exists placement_chapter_releases_idx
  on public.placement_chapter_releases (learner_clerk_user_id, chapter, changed_at desc);

-- Security: no browser access; permanent history.
alter table public.placement_questions enable row level security;
alter table public.placement_answer_keys enable row level security;
alter table public.placement_chapter_submissions enable row level security;
alter table public.placement_chapter_releases enable row level security;
revoke all on public.placement_questions from anon, authenticated;
revoke all on public.placement_answer_keys from anon, authenticated;
revoke all on public.placement_chapter_submissions from anon, authenticated;
revoke all on public.placement_chapter_releases from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['placement_questions', 'placement_answer_keys', 'placement_chapter_submissions', 'placement_chapter_releases'] loop
    execute format('drop trigger if exists %I_immutable on public.%I', t, t);
    execute format(
      'create trigger %I_immutable before update or delete on public.%I for each row execute function public.prevent_history_change()',
      t, t);
  end loop;
end $$;

-- 5. Database-level checks on who may act -------------------------------------

-- True when the reviewer is assigned to the learner and her latest reviewer-access consent is granted.
create or replace function public.placement_reviewer_may_act(reviewer text, learner text)
returns boolean
language sql stable security invoker set search_path = public
as $$
  select reviewer <> learner
    and exists (select 1 from public.reviewer_assignments a where a.reviewer_clerk_user_id = reviewer and a.learner_clerk_user_id = learner)
    and coalesce((select c.granted from public.consent_records c where c.clerk_user_id = learner and c.kind = 'reviewer_access' order by c.recorded_at desc limit 1), false);
$$;
revoke execute on function public.placement_reviewer_may_act(text, text) from public, anon, authenticated;
grant execute on function public.placement_reviewer_may_act(text, text) to service_role;

create or replace function public.check_placement_chapter_event()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.event = 'submitted' and new.actor_clerk_user_id <> new.clerk_user_id then
    raise exception 'only the learner can submit her own chapter';
  end if;
  if new.event = 'reopened' and not public.placement_reviewer_may_act(new.actor_clerk_user_id, new.clerk_user_id) then
    raise exception 'only her assigned reviewer can reopen a chapter';
  end if;
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists placement_chapter_submissions_check on public.placement_chapter_submissions;
create trigger placement_chapter_submissions_check before insert on public.placement_chapter_submissions
  for each row execute function public.check_placement_chapter_event();

create or replace function public.check_placement_release()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not public.placement_reviewer_may_act(new.changed_by, new.learner_clerk_user_id) then
    raise exception 'only her assigned reviewer can release results';
  end if;
  new.changed_at := now();
  return new;
end;
$$;
drop trigger if exists placement_chapter_releases_check on public.placement_chapter_releases;
create trigger placement_chapter_releases_check before insert on public.placement_chapter_releases
  for each row execute function public.check_placement_release();

-- 6. Private image bucket -------------------------------------------------------
-- Files are named by content hash and never replaced; shown through
-- short-lived signed links created by server code only.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('placement-images', 'placement-images', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 7. "Support used" is not asked on Placement Test questions ------------------
-- Every other question (the introductory assessment) must still have it.
-- Existing rows all have a value, so the check passes for them unchanged.

alter table public.question_attempts alter column assistance drop not null;
alter table public.question_attempts drop constraint if exists question_attempts_assistance_required;
alter table public.question_attempts add constraint question_attempts_assistance_required
  check (assistance is not null or question_id like 'pt-%');

-- 8. Import function: one transaction, insert-only ---------------------------
-- payload: { "questions": [ { question_id, version, chapter, position, tier,
--   skill, first_principles, syllabus_ref, type, prompt, image, options, parts,
--   allow_dont_know, content_hash, key: { correct_option, model_answer,
--   key_points, misconceptions, descriptors, teaching_note } } ] }
-- Unchanged versions are skipped. A changed question at an existing version,
-- a lower version, or a change of chapter or type is refused, and nothing is
-- written. Never updates or deletes.

create or replace function public.placement_import(payload jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  q jsonb;
  existing record;
  latest record;
  inserted integer := 0;
  unchanged integer := 0;
begin
  for q in select * from jsonb_array_elements(payload -> 'questions') loop
    select content_hash into existing from public.placement_questions
      where question_id = q ->> 'question_id' and version = (q ->> 'version')::integer;
    if found then
      if existing.content_hash <> q ->> 'content_hash' then
        raise exception '% version % already exists with different content; increase the version', q ->> 'question_id', q ->> 'version';
      end if;
      unchanged := unchanged + 1;
      continue;
    end if;

    select version, chapter, type into latest from public.placement_questions
      where question_id = q ->> 'question_id' order by version desc limit 1;
    if found then
      if latest.version > (q ->> 'version')::integer then
        raise exception '% is already at version %; versions only increase', q ->> 'question_id', latest.version;
      end if;
      if latest.chapter <> (q ->> 'chapter')::integer or latest.type <> q ->> 'type' then
        raise exception '% cannot change chapter or type', q ->> 'question_id';
      end if;
    end if;

    if (q ->> 'type') = 'multiple_choice' and not exists (
      select 1 from jsonb_array_elements(q -> 'options') option where option ->> 'id' = q -> 'key' ->> 'correct_option'
    ) then
      raise exception '% correct option is not one of its options', q ->> 'question_id';
    end if;
    if (q ->> 'type') <> 'multiple_choice' and (q -> 'key' ->> 'correct_option') is not null then
      raise exception '% is not multiple choice and cannot have a correct option', q ->> 'question_id';
    end if;

    insert into public.placement_questions (
      question_id, version, chapter, position, tier, skill, first_principles, syllabus_ref,
      type, prompt, image, options, parts, allow_dont_know, content_hash
    ) values (
      q ->> 'question_id', (q ->> 'version')::integer, (q ->> 'chapter')::integer, (q ->> 'position')::integer,
      q ->> 'tier', q ->> 'skill', (q ->> 'first_principles')::boolean, q ->> 'syllabus_ref',
      q ->> 'type', q ->> 'prompt',
      case when q -> 'image' = 'null'::jsonb then null else q -> 'image' end,
      case when q -> 'options' = 'null'::jsonb then null else q -> 'options' end,
      coalesce(q -> 'parts', '[]'::jsonb), coalesce((q ->> 'allow_dont_know')::boolean, true), q ->> 'content_hash'
    );
    insert into public.placement_answer_keys (question_id, version, correct_option, model_answer, key_points, misconceptions, descriptors, teaching_note)
    values (
      q ->> 'question_id', (q ->> 'version')::integer, q -> 'key' ->> 'correct_option', q -> 'key' ->> 'model_answer',
      q -> 'key' -> 'key_points', coalesce(q -> 'key' -> 'misconceptions', '[]'::jsonb), q -> 'key' -> 'descriptors', q -> 'key' ->> 'teaching_note'
    );
    inserted := inserted + 1;
  end loop;
  return jsonb_build_object('inserted', inserted, 'unchanged', unchanged);
end;
$$;

-- Only the server (service role) may run the import; browser keys cannot.
revoke execute on function public.placement_import(jsonb) from public, anon, authenticated;
grant execute on function public.placement_import(jsonb) to service_role;
revoke execute on function public.check_placement_chapter_event() from public, anon, authenticated;
revoke execute on function public.check_placement_release() from public, anon, authenticated;
```

### 1b. `0009_placement_result_visibility.sql` (word for word)

```sql
-- 0009: Placement Test results are released per question.
--
-- Additive. Creates one table, one trigger function and its triggers. Changes
-- nothing existing; placement_chapter_releases (0008) is kept with its history
-- but no longer decides what the learner sees.
--
-- Rule (in app code, src/lib/placement/logic.ts): a placement result is shown
-- to the learner when her chapter is submitted and her latest attempt has a
-- review from David. David can withdraw it; the latest event wins, where a
-- review counts as "shown". Every event is a new row — nothing is edited or
-- deleted.
--
-- Security model (same as 0001-0008): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only. The trigger re-checks that
-- the actor is the learner's assigned, consented reviewer.

create table if not exists public.placement_result_visibility (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.question_attempts (id),
  event text not null check (event in ('withdrawn', 'shown')),
  changed_by text not null,
  changed_at timestamptz not null default now()
);
create index if not exists placement_result_visibility_attempt_idx
  on public.placement_result_visibility (attempt_id, changed_at desc);

alter table public.placement_result_visibility enable row level security;
revoke all on public.placement_result_visibility from anon, authenticated;

drop trigger if exists placement_result_visibility_immutable on public.placement_result_visibility;
create trigger placement_result_visibility_immutable before update or delete on public.placement_result_visibility
  for each row execute function public.prevent_history_change();

create or replace function public.check_placement_result_visibility()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  learner text;
  question text;
begin
  select clerk_user_id, question_id into learner, question from public.question_attempts where id = new.attempt_id;
  if question is null or question not like 'pt-%' then
    raise exception 'only Placement Test results can be withdrawn or shown';
  end if;
  if not public.placement_reviewer_may_act(new.changed_by, learner) then
    raise exception 'only her assigned reviewer can withdraw or show a result';
  end if;
  new.changed_at := now();
  return new;
end;
$$;
revoke execute on function public.check_placement_result_visibility() from public, anon, authenticated;

drop trigger if exists placement_result_visibility_check on public.placement_result_visibility;
create trigger placement_result_visibility_check before insert on public.placement_result_visibility
  for each row execute function public.check_placement_result_visibility();
```

### 1c. `0010_placement_chapter_visibility.sql` (word for word)

```sql
-- 0010: Placement Test chapters are visible per learner, hidden by default.
--
-- Additive. Creates one table, one trigger function and its triggers. Changes
-- nothing existing.
--
-- Rule (in app code): a learner sees a Placement Test chapter only when the
-- latest row for (learner, chapter) says visible = true. No row = hidden. So a
-- chapter can be imported and checked by the reviewer before any learner sees
-- it, and switched on for one learner (e.g. a test learner) without anyone
-- else seeing it. The Placement Test menu item is hidden for a learner until
-- at least one chapter is visible to her.
--
-- Append-only: switching off adds a row with visible = false; nothing is
-- edited or deleted.
--
-- Security model (same as 0001-0009): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only. The trigger re-checks that
-- the actor is the learner's assigned, consented reviewer (the same check as
-- placement_chapter_releases and placement_result_visibility, from 0008).

create table if not exists public.placement_chapter_visibility (
  id uuid primary key default gen_random_uuid(),
  learner_clerk_user_id text not null,
  chapter integer not null check (chapter between 1 and 21),
  visible boolean not null,
  changed_by text not null,
  changed_at timestamptz not null default now()
);
create index if not exists placement_chapter_visibility_idx
  on public.placement_chapter_visibility (learner_clerk_user_id, chapter, changed_at desc);

alter table public.placement_chapter_visibility enable row level security;
revoke all on public.placement_chapter_visibility from anon, authenticated;

drop trigger if exists placement_chapter_visibility_immutable on public.placement_chapter_visibility;
create trigger placement_chapter_visibility_immutable before update or delete on public.placement_chapter_visibility
  for each row execute function public.prevent_history_change();

create or replace function public.check_placement_chapter_visibility()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not public.placement_reviewer_may_act(new.changed_by, new.learner_clerk_user_id) then
    raise exception 'only her assigned reviewer can show or hide a chapter';
  end if;
  new.changed_at := now();
  return new;
end;
$$;
revoke execute on function public.check_placement_chapter_visibility() from public, anon, authenticated;

drop trigger if exists placement_chapter_visibility_check on public.placement_chapter_visibility;
create trigger placement_chapter_visibility_check before insert on public.placement_chapter_visibility
  for each row execute function public.check_placement_chapter_visibility();
```

---

## 2. How to apply: manual SQL in one transaction per file (recommended)

Run each file in the **production SQL editor**: paste `begin;`, then the whole file unchanged, then `commit;`. This is the same way 0001–0007 were applied.

**Not a branch merge, because:**
- Production has no migration history, so the branch was built from a schema copy.
- The branch's 0008–0010 were run by hand there, so they are not in its migration history. A merge could carry nothing, or carry an unexpected diff.
- Dashboard branching is still alpha/beta.

| Risk | Handling |
|---|---|
| Wrong project | Pre-flight (step 3) must show Lauren's data, 0007 present and no `placement_` tables |
| Partial application | `begin; … commit;`: any error rolls back the whole file |
| Copy-paste damage | Paste the whole file unchanged; never edit it in the editor |
| No migration history | Same as today; record the date in `DECISIONS.md`; make a `supabase db pull` baseline later |

---

## 3. Code to deploy, and host environment variables

**Code to deploy:**
- **Placement Test:** learner and reviewer pages, the format and importer (including production mode), per-question release, and per-learner chapter visibility.
- **Labels:** the "new" labels, the renamed outcome labels and Lauren's messages.
- **Export:** the improvements, including "Overridden by David".
- **Fixes:** the image viewer, and the message send diagnostics.

**All of it is uncommitted.** Before release:
1. `git restore supabase/migrations/0003_seed_reviewer_assignment.sql` (the only change there is a trailing blank line).
2. Commit on a release branch, open a pull request, and run `npm test`, `npm run lint` and `npm run build` (all passing: 193 tests).
3. Merge to `main` (which deploys) only at **step 7** of the release session, after the migrations.

**Host environment variables (names only; nothing new for this release):**
- Clerk:
  - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`;
  - `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`;
  - `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL`.
- Supabase: `NEXT_PUBLIC_SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`).
- Optional: `MAX_ATTACHMENTS_PER_QUESTION`.
- **Never on the host:** `PLACEMENT_IMPORT_ALLOWED_HOST`, or anything from `.env.production-import.local`. The importer runs only on your computer.
- AI stays off in code. No email is sent.
- **Check** which database the host's **Preview** environment uses.

---

## 4. Importer production mode (built; owner runs it, never Claude)

`npm run placement:import -- content-private/placement/placement-ch01.json --target=production` (add `--apply` to write)

- **Off by default:** without `--target=production`, production is always refused.
- **Its own settings file:** it reads **only** `.env.production-import.local` (git-ignored), containing `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) for production. It never uses `.env.local` or the environment.
- **Production only:** the URL must be the production project, or it refuses.
- **Shows only the target:** it prints `Target: https://oupvhcgrklbedjixxjwv.supabase.co (PRODUCTION)` and never prints a key.
- **Report first:** it always validates and shows the dry-run report first.
- **Typed confirmation:** with `--apply`, you must **type the project ref** `oupvhcgrklbedjixxjwv` at an interactive prompt. Any other answer cancels. No flag can replace it, and it refuses when not run in an interactive Terminal.
- **Same rules as the branch importer:** samples are refused; it is insert-only, uses one transaction, and never updates or deletes.
- **Log:** each production run (dry run, cancel, apply, refusal) is written to `content-private/placement/import-log.txt` with date, URL, files and counts, never keys.

---

## 5. Hidden import: per-learner chapter visibility (built, 0010)

- **Hidden by default.** A chapter is visible to a learner only after David switches it on **for that learner**. No row means hidden.
- **Per learner:** switching it on for the test learner does not show it to Lauren.
- **Lauren's side:** she sees only her visible chapters. Her **Placement Test** menu item is hidden until at least one is visible to her. Saving, submitting and messaging on a hidden chapter are refused by the server.
- **David's side:** on Placement Results he sees every chapter, with a per-learner "Make visible to … / Hide from …" switch and a confirmation. Each switch adds a history row; nothing is edited.

---

## 6. Release session (one sitting, after ONE backup)

1. **Approvals done.** Code committed and the pull request ready, but not merged.
2. **Back up production.** Supabase dashboard → Database → Backups: confirm a completed backup from today, or use point-in-time recovery. Optionally also make a `pg_dump` to a private folder.
3. **Pre-flight (read-only), production SQL editor:**
   ```sql
   select
     to_regprocedure('public.prevent_history_change()') is not null                                as has_prevent_history_change,
     (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'reviewer_assignments'
        and column_name in ('reviewer_clerk_user_id', 'learner_clerk_user_id')) = 2                    as reviewer_assignments_ok,
     (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'consent_records'
        and column_name in ('clerk_user_id', 'kind', 'granted', 'recorded_at')) = 4                    as consent_records_ok,
     (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'question_attempts'
        and column_name in ('id', 'clerk_user_id', 'question_id', 'assistance')) = 4                   as question_attempts_ok,
     to_regclass('public.answer_replies') is not null                                                 as has_0007,
     (select count(*) from information_schema.tables where table_schema = 'public' and table_name like 'placement_%') as placement_tables,
     (select count(*) from public.question_attempts where assistance is null)                         as attempts_without_support,
     exists (select 1 from storage.buckets where id = 'placement-images')                             as bucket_already_exists;
   ```
   **Expect:**
   - `true`, `true`, `true`, `true`, `true`;
   - `placement_tables = 0`;
   - `attempts_without_support = 0`;
   - `bucket_already_exists = false`.

   **Stop if anything differs.**

   **Lauren's counts (write them down):**
   ```sql
   select
     (select count(*) from public.question_attempts where clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u') as attempts,
     (select count(*) from public.human_reviews h join public.question_attempts a on a.id = h.attempt_id where a.clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u') as reviews,
     (select count(*) from public.answer_replies where learner_clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u') as messages,
     (select count(*) from public.answer_drafts where clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u') as drafts,
     (select count(*) from public.feedback_views where clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u') as feedback_seen;
   ```
4. **Apply 0008** (`begin;` + file + `commit;`), then check:
   ```sql
   select table_name from information_schema.tables where table_schema = 'public' and table_name like 'placement_%' order by 1;
   select id, public, file_size_limit from storage.buckets where id = 'placement-images';
   ```
   **Expect:**
   - 4 tables: `placement_answer_keys`, `placement_chapter_releases`, `placement_chapter_submissions`, `placement_questions`;
   - the bucket private (`public = false`), with a limit of `2097152`.
5. **Apply 0009** the same way. **Expect** `placement_result_visibility` in the list.
6. **Apply 0010** the same way. **Expect** `placement_chapter_visibility` in the list, then:
   ```sql
   select count(*) from public.placement_chapter_visibility; -- 0: every chapter hidden from everyone
   ```
7. **Deploy the code:** merge the pull request to `main`, and wait for the production deployment to finish.
8. **Flag the test accounts:** production Clerk → Users → the test reviewer and the test learner → Metadata → **Public**: add `"testAccount": true` next to `"role"`.
9. **Import Chapter 1** (your Terminal, production mode): dry run, read the report, then `--apply` and type the ref.
10. **Production test script** (below). It uses only the test accounts; Chapter 1 is switched on for the **test learner only**.
11. **Lauren's counts again** (the same query as step 3). **They must be identical.**
12. **Later**, when you are happy: switch Chapter 1 on for **Lauren** in Placement Results, and tell her.

### Rollback
- **Code:** use your host's instant rollback to the previous production deployment. The old code ignores the new tables. Placement attempts, if any, would show untitled in the old queue.
- **Database:** **leave 0008–0010 in place.** They are additive and unused by the old code. Never drop tables to roll back.
- **Hide everything quickly, without a rollback:** in Placement Results, "Hide from …" each visible chapter (it adds rows).
- **Support-used rule (only if needed, and only if no placement attempts exist):**
  ```sql
  begin;
  alter table public.question_attempts drop constraint if exists question_attempts_assistance_required;
  alter table public.question_attempts alter column assistance set not null; -- fails safely if any empty values exist
  commit;
  ```
- **Last resort:** restore the step-2 backup. This loses everything written after it, and is only on your explicit decision.

### What you must do manually
- **The backup (step 2)**, and running steps 3–6 in the production SQL editor.
- **Create `.env.production-import.local`** in the project folder, holding production's `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`. It is git-ignored. Never paste keys into chat.
- **Flag the two production test accounts** (step 8).
- **Confirm in production** that the test learner has granted reviewer access, that the test reviewer is assigned to the test learner, and that **Lauren is not assigned to the test reviewer.**
- **Check the host's Preview database** (section 3).

### Production test script (test reviewer and test learner only)
1. **Baseline:** Lauren's counts written down (step 3).
2. **Test learner, nothing open:** sign in. **No "Placement Test" menu item.** Visiting `/study/placement` says no chapters are open.
3. **Test reviewer, the switch:** Placement Results shows Chapter 1 as "Hidden from <test learner>". Press **Make visible to <test learner>** and confirm. Read-only check that **Lauren still has none**:
   ```sql
   select learner_clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u' as is_lauren, chapter, visible from public.placement_chapter_visibility order by changed_at;
   -- expect only rows with is_lauren = false
   ```
4. **Test learner, after the switch:** reload. The **Placement Test** menu item appears, and only Chapter 1 is listed. Answer every question (use "I don't know" at least once), then **Submit chapter**.
5. **Test reviewer, review:** the Review Queue shows "New answer" items. On Placement Results:
   - "Confirm all that match the key";
   - review one mismatch as Correct (to test the override);
   - grade one written answer "Incomplete, needs more" with a private note;
   - withdraw one result, then "Show result again".
6. **Test learner, results:** results appear per question with "New result". Multiple choice shows only "You answered: right / wrong" or "You didn't know"; written shows the label plus its message. **Never** the correct option, model answer, key points, descriptors, teaching note or the note.
7. **Messages:** send one each way on a Chapter 1 question.
8. **Export (test reviewer):** tick "Export a test account", then download.
   - The report is marked **TEST ACCOUNT** and **PRIVATE — REVIEWER ONLY**.
   - The Placement section has the Question and private columns and split counts.
   - The overridden answer shows "Overridden by David (key: incorrect)".
   - Without ticking, the test account is not offered.
9. **Hide again:** "Hide from <test learner>". As the test learner, Chapter 1 and the menu item disappear.
10. **Lauren's counts again:** they must be **identical** to step 1.
11. **Later:** switch Chapter 1 on for Lauren.

---

## 7. "Overridden by David" export marker (built)

**Definition:** a multiple-choice answer (not "I don't know") that David has reviewed, where his result differs from the key:
- the key matches, but David marked it Incorrect; or
- the key does not match, but David marked it Correct.

**In the export:**
- the Result cell reads, for example, `Incorrect — Overridden by David (key: correct)`;
- the multiple-choice count line ends `· N overridden by David`;
- `placement.csv` has `overridden_by_david` (`yes (key: …)` / `no`).

**Lauren never sees it.**
