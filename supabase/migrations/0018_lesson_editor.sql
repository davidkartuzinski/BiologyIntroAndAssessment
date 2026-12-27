-- 0018: unfinished lessons, and pictures uploaded for lessons.
--
-- Run BEFORE deploying the code that uses it. It does not depend on 0017, so
-- the two can be run in either order. The code from before this change keeps
-- working once it is applied. Safe to run twice.
-- Additive: no existing table or row is changed.
--
-- lesson_working_copies: a lesson an Administrator is still writing, one row
-- per lesson. The editor saves over it while they type, like answer_drafts. It
-- may be incomplete, and students never see it. When it is saved as a version
-- it becomes a normal row in lesson_drafts and the working copy is removed.
-- "revision" goes up with every save, so two open windows cannot silently save
-- over each other. "base_version" is the saved version the writing started from
-- (0 for a new lesson).
--
-- lesson-images: a private Storage bucket. Pictures are only sent out by the
-- site, after it checks that the person has an approved account.
--
-- Security model (same as 0001-0016): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only.

begin;

create table if not exists public.lesson_working_copies (
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  subject text not null check (subject ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  lesson_id text not null check (lesson_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  base_version integer not null default 0 check (base_version >= 0),
  revision integer not null default 1 check (revision > 0),
  title text not null check (char_length(title) between 1 and 300),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  private jsonb not null default '{}'::jsonb,
  updated_by text not null check (char_length(updated_by) between 1 and 200),
  updated_at timestamptz not null default now(),
  primary key (site, subject, lesson_id),
  -- Private guidance must never sit in the column students' pages could one day read.
  check (not (content ? 'private')),
  check (pg_column_size(content) + pg_column_size(private) < 1000000)
);

alter table public.lesson_working_copies enable row level security;
revoke all on public.lesson_working_copies from anon, authenticated;
grant select, insert, update, delete on public.lesson_working_copies to service_role;

-- Private bucket: no public access, 4 MB limit, JPEG/PNG/WebP only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-images', 'lesson-images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
