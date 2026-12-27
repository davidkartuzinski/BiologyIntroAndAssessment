-- 0014: who agreed to the privacy page and terms for each account, and two
-- security improvements.
--
-- Run after 0013 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice. No
-- existing row is changed or deleted.
--
-- 1. account_consents. One row for each thing that happened, newest wins:
--      adult      the account holder said they are 18 or older and agreed
--      parent     a parent or guardian agreed for someone under 18
--      confirmed  an Administrator checked with that parent or guardian
--      withdrawn  the parent or guardian took the agreement back
--    Nothing about the child is stored: no name, age or date of birth.
--    Access: row level security is on with no policies, and browser keys are
--    revoked; server code with the service role only.
-- 2. The older tables still let browser keys ask for rows. Row level security
--    already answered with nothing; now the question itself is refused, as on
--    every newer table.
-- 3. Two older trigger functions get a fixed search path, like the newer ones.

begin;

create table if not exists public.account_consents (
  id bigint generated always as identity primary key,
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  clerk_user_id text not null check (char_length(clerk_user_id) between 1 and 200),
  event text not null check (event in ('adult', 'parent', 'confirmed', 'withdrawn')),
  -- The privacy page and terms that were on the site at that moment.
  policy_version integer not null check (policy_version > 0),
  guardian_name text check (char_length(guardian_name) between 2 and 120),
  guardian_email text check (char_length(guardian_email) between 3 and 254),
  confirmed_by text check (char_length(confirmed_by) between 1 and 200),
  deletion_requested boolean not null default false,
  recorded_at timestamptz not null default now(),
  constraint account_consents_guardian check ((event = 'parent') = (guardian_name is not null) and (event = 'parent') = (guardian_email is not null)),
  constraint account_consents_confirmed check ((event = 'confirmed') = (confirmed_by is not null)),
  constraint account_consents_deletion check (event = 'withdrawn' or not deletion_requested)
);

create index if not exists account_consents_latest on public.account_consents (site, clerk_user_id, id desc);

alter table public.account_consents enable row level security;
revoke all on public.account_consents from anon, authenticated;
grant select, insert on public.account_consents to service_role;

-- The date is always the server's own, and "confirmed" and "withdrawn" only follow an agreement by a parent.
create or replace function public.check_account_consent()
returns trigger language plpgsql security invoker set search_path = public as $$
declare latest text;
begin
  new.recorded_at := now();
  if new.event in ('confirmed', 'withdrawn') then
    select c.event into latest from public.account_consents c
      where c.site = new.site and c.clerk_user_id = new.clerk_user_id
      order by c.id desc limit 1;
    if latest is null or latest not in ('parent', 'confirmed') then
      raise exception 'no parent or guardian agreement to change';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.check_account_consent() from public, anon, authenticated;

drop trigger if exists account_consents_check on public.account_consents;
create trigger account_consents_check before insert on public.account_consents
  for each row execute function public.check_account_consent();

-- Permanent history: no editing, no deleting (function from 0002).
drop trigger if exists account_consents_immutable on public.account_consents;
create trigger account_consents_immutable before update or delete on public.account_consents
  for each row execute function public.prevent_history_change();

revoke all on
  public.ai_feedback, public.answer_drafts, public.attempt_attachments, public.consent_records,
  public.feedback_flags, public.feedback_views, public.glossary_entries, public.human_reviews,
  public.question_attempts, public.reviewer_assignments
from anon, authenticated;

alter function public.prevent_history_change() set search_path = public;
alter function public.check_answer_reply() set search_path = public;

commit;
