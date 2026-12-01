-- BRANCH ONLY: remove the first draft of migration 0008 so the revised 0008 can be applied.
--
-- Run ONLY in the SQL editor of the "placement-test-dev" branch. Never in production.
-- This is maintenance, not a migration: it lives outside supabase/migrations/ so it
-- can never run automatically.
--
-- Safety: everything runs in one transaction, and it stops without changing
-- anything if
--   * Lauren's production account has any attempts here (that means production), or
--   * any first-draft placement table has rows, or any placement attempt exists.
--
-- It drops only objects created by the first draft of 0008. It does NOT touch
-- question_attempts rows, reviews, messages, glossary, drafts or photos.

begin;

do $$
begin
  -- 1. Refuse on production: Lauren's real account has attempts only there.
  if exists (select 1 from public.question_attempts where clerk_user_id = 'user_3LpKNJ84Zo6hc1WCkbtDIoX9t9u') then
    raise exception 'STOPPED: this looks like PRODUCTION (Lauren''s attempts exist). Nothing was changed.';
  end if;

  -- 2. Refuse unless the first-draft tables are empty.
  if to_regclass('public.placement_questions') is not null and exists (select 1 from public.placement_questions) then
    raise exception 'STOPPED: placement_questions has rows. Nothing was changed.';
  end if;
  if to_regclass('public.placement_answer_keys') is not null and exists (select 1 from public.placement_answer_keys) then
    raise exception 'STOPPED: placement_answer_keys has rows. Nothing was changed.';
  end if;
  if to_regclass('public.placement_chapter_submissions') is not null and exists (select 1 from public.placement_chapter_submissions) then
    raise exception 'STOPPED: placement_chapter_submissions has rows. Nothing was changed.';
  end if;
  if exists (select 1 from public.question_attempts where question_id like 'pt-%') then
    raise exception 'STOPPED: placement attempts exist. Nothing was changed.';
  end if;
end $$;

-- 3. Remove the first draft's objects (empty, verified above).
drop function if exists public.placement_import(jsonb);
drop table if exists public.placement_answer_keys;
drop table if exists public.placement_chapter_submissions;
drop table if exists public.placement_questions;

-- The support-used rule from the first draft stays as it was; the revised 0008
-- re-creates it identically (drop constraint if exists + add).

commit;

-- Check: should list no placement_* tables.
select table_name from information_schema.tables where table_schema = 'public' and table_name like 'placement_%';
