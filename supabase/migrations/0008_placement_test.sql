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
