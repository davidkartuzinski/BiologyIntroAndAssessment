-- 0015: published lessons, and what students write in them.
--
-- Run after 0014 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
-- Additive: no existing table or row is changed.
--
-- lesson_publications: one row each time an Administrator shows a version of a
-- lesson to students, or hides the lesson. Append-only, newest row wins.
--
-- published_lessons: a view of what students may read right now. It leaves out
-- the "private" part (answers and teacher notes), so code for students cannot
-- send it by mistake.
--
-- lesson_entries: what a student typed, one row per block and lesson version.
-- It is a working copy that is saved over as they type, like answer_drafts.
-- When a lesson gets a new version, the earlier rows stay.
--
-- Security model (same as 0001-0014): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only.

begin;

create table if not exists public.lesson_publications (
  id bigint generated always as identity primary key,
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  draft_id uuid not null references public.lesson_drafts (id),
  subject text not null,
  lesson_id text not null,
  version integer not null,
  visible boolean not null,
  changed_by text not null check (char_length(changed_by) between 1 and 200),
  changed_at timestamptz not null default now()
);
create index if not exists lesson_publications_latest on public.lesson_publications (site, subject, lesson_id, id desc);
create index if not exists lesson_publications_draft on public.lesson_publications (draft_id);

create table if not exists public.lesson_entries (
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  clerk_user_id text not null check (char_length(clerk_user_id) between 1 and 200),
  subject text not null,
  lesson_id text not null,
  lesson_version integer not null check (lesson_version > 0),
  block_id text not null check (char_length(block_id) between 1 and 80),
  -- The kind of block that was filled in, so old answers are never put into a different activity.
  block_kind text not null check (char_length(block_kind) between 1 and 80),
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) < 200000),
  updated_at timestamptz not null default now(),
  primary key (site, clerk_user_id, subject, lesson_id, block_id, lesson_version)
);

alter table public.lesson_publications enable row level security;
alter table public.lesson_entries enable row level security;
revoke all on public.lesson_publications, public.lesson_entries from anon, authenticated;
grant select, insert on public.lesson_publications to service_role;
grant select, insert, update, delete on public.lesson_entries to service_role;

-- The lesson's details are copied from the draft itself, never taken from the caller. Only lessons can be published, not lesson plans.
create or replace function public.check_lesson_publication()
returns trigger language plpgsql security invoker set search_path = public as $$
declare draft record;
begin
  select d.site, d.kind, d.subject, d.content_id, d.version into draft from public.lesson_drafts d where d.id = new.draft_id;
  if not found or draft.kind <> 'lesson' or draft.site <> new.site then
    raise exception 'only a saved lesson of this site can be published';
  end if;
  new.subject := draft.subject;
  new.lesson_id := draft.content_id;
  new.version := draft.version;
  new.changed_at := now();
  return new;
end;
$$;
revoke execute on function public.check_lesson_publication() from public, anon, authenticated;

drop trigger if exists lesson_publications_check on public.lesson_publications;
create trigger lesson_publications_check before insert on public.lesson_publications
  for each row execute function public.check_lesson_publication();
drop trigger if exists lesson_publications_immutable on public.lesson_publications;
create trigger lesson_publications_immutable before update or delete on public.lesson_publications
  for each row execute function public.prevent_history_change();

create or replace view public.published_lessons with (security_invoker = true) as
  select latest.site, latest.subject, latest.lesson_id, latest.version, latest.changed_at as published_at,
         draft.title, draft.content ->> 'summary' as summary, draft.content
  from (
    select distinct on (p.site, p.subject, p.lesson_id) p.*
    from public.lesson_publications p
    order by p.site, p.subject, p.lesson_id, p.id desc
  ) latest
  join public.lesson_drafts draft on draft.id = latest.draft_id
  where latest.visible;
revoke all on public.published_lessons from anon, authenticated;
grant select on public.published_lessons to service_role;

commit;
