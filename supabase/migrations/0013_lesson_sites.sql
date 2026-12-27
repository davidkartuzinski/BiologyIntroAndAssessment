-- 0013: which teaching site each lesson draft and API key belongs to.
--
-- Run after 0012 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
--
-- Sites can later share one database without their lesson ids colliding. Every
-- existing row becomes 'lauren-studies', the only site today. A key can only
-- save drafts for its own site. No draft is edited or deleted, and the triggers
-- and access rules from 0012 stay as they are.

begin;

alter table public.lesson_api_keys
  add column if not exists site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
alter table public.lesson_drafts
  add column if not exists site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- The new rules are dropped first so that a second run rebuilds them.
alter table public.lesson_drafts drop constraint if exists lesson_drafts_api_key_site_fkey;
alter table public.lesson_api_keys drop constraint if exists lesson_api_keys_id_site_key;
alter table public.lesson_api_keys add constraint lesson_api_keys_id_site_key unique (id, site);
alter table public.lesson_drafts drop constraint if exists lesson_drafts_api_key_id_fkey;
alter table public.lesson_drafts add constraint lesson_drafts_api_key_site_fkey
  foreign key (api_key_id, site) references public.lesson_api_keys (id, site);

alter table public.lesson_drafts drop constraint if exists lesson_drafts_kind_subject_content_id_version_key;
alter table public.lesson_drafts drop constraint if exists lesson_drafts_site_version_key;
alter table public.lesson_drafts add constraint lesson_drafts_site_version_key
  unique (site, kind, subject, content_id, version);

commit;
