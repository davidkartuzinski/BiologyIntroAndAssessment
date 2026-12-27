-- 0012: lesson and lesson plan drafts, and the keys the lesson API accepts.
--
-- Additive. Creates two tables, one trigger function and its triggers. Changes
-- nothing existing and touches no attempt, review, reply or other history.
--
-- lesson_drafts: one row per saved version. Append-only, like the other history
-- tables: a change is a new version, never an edit. "content" is what a learner
-- may one day see; "private" (marking and teacher notes) is a separate column so
-- learner-facing code can leave it out of its query. Nothing here is shown to
-- learners: publishing is a later step.
--
-- lesson_api_keys: only the SHA-256 hash of a key is stored. A key is limited to
-- the subjects listed on it. The only change allowed is turning a key off.
--
-- site: which teaching site a row belongs to, so sites can later share one
-- database without their lesson ids colliding. Every row is lauren-studies today.
-- A key can only save drafts for its own site.
--
-- Security model (same as 0001-0011): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only.

create table if not exists public.lesson_api_keys (
  id uuid primary key default gen_random_uuid(),
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 80),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  key_hint text not null check (char_length(key_hint) = 4),
  subjects text[] not null check (cardinality(subjects) between 1 and 20),
  created_by text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (id, site)
);

create table if not exists public.lesson_drafts (
  id uuid primary key default gen_random_uuid(),
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind text not null check (kind in ('lesson', 'lesson-plan')),
  subject text not null check (subject ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  content_id text not null check (content_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  version integer not null check (version > 0),
  title text not null,
  content jsonb not null,
  private jsonb not null default '{}'::jsonb,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  api_key_id uuid,
  created_by text,
  created_at timestamptz not null default now(),
  unique (site, kind, subject, content_id, version),
  foreign key (api_key_id, site) references public.lesson_api_keys (id, site),
  -- Every draft names who saved it: a signed-in person or an API key.
  check (num_nonnulls(api_key_id, created_by) = 1),
  -- Private guidance must never sit in the learner-visible column.
  check (not (content ? 'private'))
);
create index if not exists lesson_drafts_api_key_idx on public.lesson_drafts (api_key_id);

alter table public.lesson_api_keys enable row level security;
alter table public.lesson_drafts enable row level security;
revoke all on public.lesson_api_keys, public.lesson_drafts from anon, authenticated;

drop trigger if exists lesson_drafts_immutable on public.lesson_drafts;
create trigger lesson_drafts_immutable before update or delete on public.lesson_drafts
  for each row execute function public.prevent_history_change();

create or replace function public.check_lesson_api_key_change()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'lesson API keys are turned off, not deleted';
  end if;
  if old.revoked_at is not null or new.revoked_at is null
     or (to_jsonb(new) - 'revoked_at') <> (to_jsonb(old) - 'revoked_at') then
    raise exception 'the only change allowed to a lesson API key is turning it off';
  end if;
  new.revoked_at := now(); -- the server clock, never a client-supplied time
  return new;
end;
$$;
revoke execute on function public.check_lesson_api_key_change() from public, anon, authenticated;

drop trigger if exists lesson_api_keys_change on public.lesson_api_keys;
create trigger lesson_api_keys_change before update or delete on public.lesson_api_keys
  for each row execute function public.check_lesson_api_key_change();
