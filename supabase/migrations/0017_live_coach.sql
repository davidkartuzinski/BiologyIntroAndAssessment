-- 0017: Live Coaches, the people outside the site that a student explains or
-- shows something to.
--
-- Run after 0016 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
-- Additive: no existing table or row is changed.
--
-- coach_invitations: one row for each time a student asks someone. The trigger
-- below decides whether it is allowed, so no page or script can go around the
-- limits. The coach's reply is kept in the same row.
--
-- coach_stops: addresses that asked for no more email. Only a fingerprint
-- (hash) of the address is kept. It is checked before every invitation.
--
-- These rows can be deleted on request, unlike the history tables: a coach is
-- not a member of the site.
--
-- Security model (same as 0001-0016): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only.

begin;

create table if not exists public.coach_invitations (
  id uuid primary key default gen_random_uuid(),
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  student_id text not null check (char_length(student_id) between 1 and 200),
  -- The saved lesson version the student was reading, so the coach always gets the matching explanation.
  draft_id uuid not null references public.lesson_drafts (id),
  subject text not null,
  lesson_id text not null,
  block_id text not null check (char_length(block_id) between 1 and 80),
  student_name text not null check (char_length(student_name) between 1 and 40),
  coach_name text not null check (char_length(coach_name) between 1 and 40),
  -- Removed when the coach asks for no more email. coach_key is the fingerprint of the same address.
  coach_email text check (char_length(coach_email) between 3 and 254),
  coach_key text not null check (coach_key ~ '^[0-9a-f]{64}$'),
  knows_topic boolean not null default false,
  -- Fingerprint of the parent's or guardian's address, for a student under 18.
  parent_key text check (parent_key ~ '^[0-9a-f]{64}$'),
  state text not null default 'sending' check (state in
    ('waiting_parent', 'refused', 'sending', 'sent', 'failed', 'cancelled', 'declined', 'stopped', 'expired', 'answered')),
  -- Only fingerprints of the private links are kept. The links themselves exist only in the emails.
  parent_token_hash text unique,
  coach_token_hash text unique,
  approved_at timestamptz,
  approval_withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  answered_at timestamptz,
  outcome text check (outcome in ('understood', 'study_more')),
  notes text check (char_length(notes) <= 2000),
  listen_again boolean not null default false,
  future_lessons boolean not null default false,
  course_news boolean not null default false,
  constraint coach_invitations_answer check ((state = 'answered') = (outcome is not null) and (state = 'answered') = (answered_at is not null))
);
create index if not exists coach_invitations_student on public.coach_invitations (site, student_id, created_at desc);
create index if not exists coach_invitations_coach on public.coach_invitations (site, coach_key);
create index if not exists coach_invitations_recent on public.coach_invitations (site, created_at desc);
create index if not exists coach_invitations_draft on public.coach_invitations (draft_id);

create table if not exists public.coach_stops (
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  address_key text not null check (address_key ~ '^[0-9a-f]{64}$'),
  stopped_at timestamptz not null default now(),
  primary key (site, address_key)
);

alter table public.coach_invitations enable row level security;
alter table public.coach_stops enable row level security;
revoke all on public.coach_invitations, public.coach_stops from anon, authenticated;
grant select, insert, update, delete on public.coach_invitations to service_role;
grant select, insert, delete on public.coach_stops to service_role;

-- Every rule about who may be emailed. Each refusal is a short code that the site turns into a sentence.
create or replace function public.check_coach_invitation()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  consent text;
  replied record;
begin
  -- One at a time, so two requests at the same moment cannot both pass a limit.
  perform pg_advisory_xact_lock(hashtext('coach_invitations:' || new.site));
  new.created_at := now();

  -- Only a lesson that students can read right now.
  if not exists (
    select 1 from public.lesson_drafts draft
    join public.published_lessons shown
      on shown.site = draft.site and shown.subject = draft.subject and shown.lesson_id = draft.content_id and shown.version = draft.version
    where draft.id = new.draft_id and draft.site = new.site and draft.kind = 'lesson'
      and draft.subject = new.subject and draft.content_id = new.lesson_id
  ) then
    raise exception 'coach:lesson_closed';
  end if;

  -- Someone must have said whether a parent or guardian is responsible for this account, and the row must agree with it.
  select c.event into consent from public.account_consents c
    where c.site = new.site and c.clerk_user_id = new.student_id order by c.id desc limit 1;
  if consent is null or consent = 'withdrawn' or (consent = 'adult') <> (new.parent_key is null) then
    raise exception 'coach:no_agreement';
  end if;

  if exists (select 1 from public.coach_stops s where s.site = new.site and s.address_key = new.coach_key) then
    raise exception 'coach:stopped';
  end if;

  update public.coach_invitations i set state = 'expired'
    where i.site = new.site and i.student_id = new.student_id
      and ((i.state = 'waiting_parent' and i.created_at < now() - interval '14 days')
        or (i.state = 'sent' and i.sent_at < now() - interval '30 days'));

  -- One coach at a time for each activity.
  if exists (select 1 from public.coach_invitations i
    where i.site = new.site and i.student_id = new.student_id and i.subject = new.subject and i.lesson_id = new.lesson_id and i.block_id = new.block_id
      and i.state in ('waiting_parent', 'sending', 'sent')) then
    raise exception 'coach:already_asked';
  end if;

  if (select count(*) from public.coach_invitations i
    where i.site = new.site and i.student_id = new.student_id and i.subject = new.subject and i.lesson_id = new.lesson_id and i.block_id = new.block_id
      and i.state <> 'failed') >= 3 then
    raise exception 'coach:activity_limit';
  end if;
  if (select count(*) from public.coach_invitations i
    where i.site = new.site and i.student_id = new.student_id and i.created_at > now() - interval '1 day') >= 10 then
    raise exception 'coach:day_limit';
  end if;
  if (select count(*) from public.coach_invitations i
    where i.site = new.site and i.student_id = new.student_id and i.created_at > now() - interval '30 days') >= 60 then
    raise exception 'coach:month_limit';
  end if;
  -- An invitation is at most two emails, and the email service allows 100 a day on its free plan.
  if (select count(*) from public.coach_invitations i
    where i.site = new.site and i.created_at > now() - interval '1 day') >= 40 then
    raise exception 'coach:site_limit';
  end if;
  if (select count(distinct i.student_id) from public.coach_invitations i
    where i.site = new.site and i.coach_key = new.coach_key and i.student_id <> new.student_id and i.sent_at > now() - interval '30 days') >= 3 then
    raise exception 'coach:address_limit';
  end if;

  -- A second email to the same person needs their yes: "again" for this activity, "future lessons" for another one.
  select i.coach_key, i.listen_again into replied from public.coach_invitations i
    where i.site = new.site and i.student_id = new.student_id and i.subject = new.subject and i.lesson_id = new.lesson_id and i.block_id = new.block_id
      and i.state = 'answered' order by i.answered_at desc limit 1;
  if found then
    if replied.coach_key <> new.coach_key or not replied.listen_again then
      raise exception 'coach:already_answered';
    end if;
  elsif exists (select 1 from public.coach_invitations i
      where i.site = new.site and i.student_id = new.student_id and i.coach_key = new.coach_key and i.sent_at is not null)
    and not coalesce((select i.future_lessons from public.coach_invitations i
      where i.site = new.site and i.student_id = new.student_id and i.coach_key = new.coach_key and i.state = 'answered'
      order by i.answered_at desc limit 1), false) then
    raise exception 'coach:needs_yes';
  end if;

  -- For a student under 18, a parent or guardian approves each coach once. A parent who is the coach has nothing to approve.
  new.approved_at := null;
  new.state := 'sending';
  if new.parent_key is not null and new.parent_key <> new.coach_key then
    select max(i.approved_at) into new.approved_at from public.coach_invitations i
      where i.site = new.site and i.student_id = new.student_id and i.coach_key = new.coach_key and i.parent_key = new.parent_key
        and i.approval_withdrawn_at is null;
    if new.approved_at is null then
      if exists (select 1 from public.coach_stops s where s.site = new.site and s.address_key = new.parent_key) then
        raise exception 'coach:parent_stopped';
      end if;
      new.state := 'waiting_parent';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.check_coach_invitation() from public, anon, authenticated;

drop trigger if exists coach_invitations_check on public.coach_invitations;
create trigger coach_invitations_check before insert on public.coach_invitations
  for each row execute function public.check_coach_invitation();

commit;
