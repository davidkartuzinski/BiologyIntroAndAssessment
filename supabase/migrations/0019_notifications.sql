-- 0019: email notifications: who gets them, what is waiting for each person,
-- and a record of what was sent.
--
-- Run after 0018 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
-- Additive: no existing table or row is changed, and nothing is added to the
-- steps that save an answer, a message or a grade.
--
-- notification_people: one row per account that has been told about these
-- emails on the site, with the kinds it wants. No row means no email. The email
-- address is not kept here: it is read from the sign-in service when sending.
--
-- notification_emails: one row per email, without its content or address. It
-- limits how many are sent, and makes the link that stops the emails work.
--
-- notifications_waiting: what is new, unread and due, worked out from the
-- tables that already exist. It gives numbers, lesson titles and links only, never
-- an answer, a message or a grade.
--
-- claim_notification: allows one email and moves the person's marker in the
-- same step, so two runs at the same moment cannot send the same news twice.
--
-- Rows in both tables can be deleted on request. They are not permanent history.
--
-- Security model (same as 0001-0018): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only.

begin;

create table if not exists public.notification_people (
  site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  clerk_user_id text not null check (char_length(clerk_user_id) between 1 and 200),
  -- The role this person had when they were told. The site checks the role again before every email.
  role text not null check (role in ('student', 'reviewer', 'administrator')),
  messages boolean not null default true,
  grading boolean not null default true,
  results boolean not null default true,
  lessons boolean not null default true,
  sign_ups boolean not null default true,
  -- Everything up to this moment has been emailed or skipped.
  covered_until timestamptz not null default now(),
  told_at timestamptz not null default now(),
  primary key (site, clerk_user_id)
);

create table if not exists public.notification_emails (
  id uuid primary key default gen_random_uuid(),
  site text not null check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  clerk_user_id text not null,
  -- Only the fingerprint of the private link in the email is kept.
  stop_hash text not null unique check (stop_hash ~ '^[0-9a-f]{64}$'),
  failed boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (site, clerk_user_id) references public.notification_people (site, clerk_user_id) on delete cascade
);
create index if not exists notification_emails_person on public.notification_emails (site, clerk_user_id, created_at desc);
create index if not exists notification_emails_recent on public.notification_emails (site, created_at desc);

alter table public.notification_people enable row level security;
alter table public.notification_emails enable row level security;
revoke all on public.notification_people, public.notification_emails from anon, authenticated;
grant select, insert, update, delete on public.notification_people, public.notification_emails to service_role;

create or replace function public.notifications_waiting(p_site text)
returns table (
  clerk_user_id text, role text, covered_until timestamptz, upto timestamptz,
  messages integer, grading integer, results integer, test_results integer, chapters integer,
  coach_replies jsonb, lessons jsonb, sign_ups text[]
)
language sql stable security invoker set search_path = public
as $$
  with people as (
    -- The last minute is left for the next run, so that nothing being saved right now is missed.
    -- Nothing older than two days is ever emailed, even after a long pause.
    select p.*, now() - interval '1 minute' as upto, greatest(p.covered_until, now() - interval '2 days') as since
    from public.notification_people p
    where p.site = p_site
      -- At most one email an hour for each person.
      and not exists (select 1 from public.notification_emails e
        where e.site = p.site and e.clerk_user_id = p.clerk_user_id and e.created_at > now() - interval '1 hour')
  ),
  -- Whose work each person may see: their own, or that of a student who lets them review it.
  students as (
    select p.clerk_user_id as person, p.clerk_user_id as student, true as own from people p where p.role = 'student'
    union all
    select p.clerk_user_id, a.learner_clerk_user_id, false
    from people p join public.reviewer_assignments a on a.reviewer_clerk_user_id = p.clerk_user_id
    where p.role <> 'student' and public.placement_reviewer_may_act(p.clerk_user_id, a.learner_clerk_user_id)
  ),
  items as (
    -- Messages from the other person that are still unread.
    select p.clerk_user_id as person, 'messages' as kind, r.created_at as at, null::jsonb as detail
    from people p
    join students s on s.person = p.clerk_user_id
    join public.answer_replies r on r.learner_clerk_user_id = s.student
    where p.messages and r.created_at > p.since and r.created_at <= p.upto
      and r.sender_role = case when s.own then 'reviewer' else 'learner' end
      and case (select m.state from public.read_marks m
                where m.clerk_user_id = p.clerk_user_id and m.item_kind = 'reply' and m.item_id = r.id
                order by m.created_at desc limit 1)
          when 'read' then false
          when 'unread' then true
          else not exists (select 1 from public.reply_reads seen
            where seen.clerk_user_id = p.clerk_user_id and seen.learner_clerk_user_id = r.learner_clerk_user_id
              and seen.question_id = r.question_id and seen.last_read_at >= r.created_at)
          end

    union all
    select p.clerk_user_id, 'coach_replies', c.answered_at, jsonb_build_object('subject', c.subject, 'id', c.lesson_id)
    from people p
    join students s on s.person = p.clerk_user_id
    join public.coach_invitations c on c.site = p.site and c.student_id = s.student and c.state = 'answered'
    where p.messages and c.answered_at > p.since and c.answered_at <= p.upto

    union all
    -- The newest answer to a question, when nobody has reviewed it.
    select p.clerk_user_id, 'grading', a.submitted_at, null
    from people p
    join students s on s.person = p.clerk_user_id and not s.own
    join public.question_attempts a on a.clerk_user_id = s.student
    where p.grading and a.submitted_at > p.since and a.submitted_at <= p.upto
      and not exists (select 1 from public.human_reviews h where h.attempt_id = a.id)
      and not exists (select 1 from public.question_attempts newer
        where newer.clerk_user_id = a.clerk_user_id and newer.question_id = a.question_id and newer.attempt_number > a.attempt_number)

    union all
    -- Feedback the student has not opened. A Placement Test result counts only while the student may see it.
    select p.clerk_user_id, case when a.question_id like 'pt-%' then 'test_results' else 'results' end, h.reviewed_at, null
    from people p
    join public.question_attempts a on a.clerk_user_id = p.clerk_user_id
    join public.human_reviews h on h.attempt_id = a.id
    where p.role = 'student' and p.results and h.reviewed_at > p.since and h.reviewed_at <= p.upto
      and not exists (select 1 from public.human_reviews newer where newer.attempt_id = h.attempt_id and newer.reviewed_at > h.reviewed_at)
      and not exists (select 1 from public.feedback_views seen where seen.clerk_user_id = p.clerk_user_id and seen.human_review_id = h.id)
      and (a.question_id not like 'pt-%' or (
        coalesce((select m.state from public.read_marks m
          where m.clerk_user_id = p.clerk_user_id and m.item_kind = 'result' and m.item_id = h.id
          order by m.created_at desc limit 1), 'unread') = 'unread'
        and coalesce((select v.event from public.placement_result_visibility v
          where v.attempt_id = a.id and v.changed_at > h.reviewed_at order by v.changed_at desc limit 1), 'shown') = 'shown'
        and coalesce((select v.visible from public.placement_chapter_visibility v
          where v.learner_clerk_user_id = p.clerk_user_id and v.chapter = substring(a.question_id from 6 for 2)::integer
          order by v.changed_at desc limit 1), false)
      ))

    union all
    -- A lesson that students can read now, in a version they could not read before.
    select p.clerk_user_id, 'lessons', l.published_at,
      jsonb_build_object('title', l.title, 'subject', l.subject, 'id', l.lesson_id, 'revised', earlier.version is not null)
    from people p
    join public.published_lessons l on l.site = p.site
    left join lateral (
      select max(e.version) as version from public.lesson_publications e
      where e.site = l.site and e.subject = l.subject and e.lesson_id = l.lesson_id and e.visible and e.changed_at <= p.since
    ) earlier on true
    where p.role = 'student' and p.lessons and l.published_at > p.since and l.published_at <= p.upto
      and l.version > coalesce(earlier.version, 0)

    union all
    -- A Placement Test chapter that was opened for this student.
    select p.clerk_user_id, 'chapters', v.changed_at, null
    from people p
    join public.placement_chapter_visibility v on v.learner_clerk_user_id = p.clerk_user_id
    where p.role = 'student' and p.lessons and v.visible and v.changed_at > p.since and v.changed_at <= p.upto
      and not exists (select 1 from public.placement_chapter_visibility newer
        where newer.learner_clerk_user_id = v.learner_clerk_user_id and newer.chapter = v.chapter and newer.changed_at > v.changed_at)
      and not exists (select 1 from public.placement_chapter_visibility e
        where e.learner_clerk_user_id = v.learner_clerk_user_id and e.chapter = v.chapter and e.visible and e.changed_at <= p.since)

    union all
    -- Accounts whose agreement changed. The site then keeps only those still waiting in Sign-ups.
    select p.clerk_user_id, 'sign_ups', max(c.recorded_at), to_jsonb(c.clerk_user_id)
    from people p
    join public.account_consents c on c.site = p.site and c.event in ('adult', 'parent', 'withdrawn')
    where p.role = 'administrator' and p.sign_ups and c.recorded_at > p.since and c.recorded_at <= p.upto
    group by p.clerk_user_id, c.clerk_user_id
  )
  select p.clerk_user_id, p.role, p.covered_until, p.upto,
    (count(*) filter (where i.kind = 'messages'))::integer,
    (count(*) filter (where i.kind = 'grading'))::integer,
    (count(*) filter (where i.kind = 'results'))::integer,
    (count(*) filter (where i.kind = 'test_results'))::integer,
    (count(*) filter (where i.kind = 'chapters'))::integer,
    coalesce(jsonb_agg(i.detail order by i.at) filter (where i.kind = 'coach_replies'), '[]'::jsonb),
    coalesce(jsonb_agg(i.detail order by i.at) filter (where i.kind = 'lessons'), '[]'::jsonb),
    coalesce(array_agg(i.detail #>> '{}' order by i.at) filter (where i.kind = 'sign_ups'), '{}'::text[])
  from people p join items i on i.person = p.clerk_user_id
  group by p.clerk_user_id, p.role, p.covered_until, p.upto
  -- News waits ten minutes, so that events close together share one email. Lessons wait most of a day, or join an email that is leaving anyway.
  having min(i.at) filter (where i.kind not in ('lessons', 'chapters')) <= now() - interval '10 minutes'
      or min(i.at) filter (where i.kind in ('lessons', 'chapters')) <= now() - interval '20 hours'
  order by min(i.at);
$$;

create or replace function public.claim_notification(p_site text, p_user text, p_covered_until timestamptz, p_upto timestamptz, p_stop_hash text)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  sent_today integer;
  coach_today integer;
  claimed uuid;
begin
  -- One at a time, so that two runs cannot both pass a limit.
  perform pg_advisory_xact_lock(hashtext('notification_emails:' || p_site));

  -- The email service allows 100 emails a day on its free plan, and Live Coach requests (at most two emails each) need part of them.
  select count(*) into sent_today from public.notification_emails e where e.site = p_site and e.created_at > now() - interval '1 day';
  select 2 * count(*) into coach_today from public.coach_invitations c where c.site = p_site and c.created_at > now() - interval '1 day';
  if sent_today >= 60 or sent_today + coach_today >= 90 then
    raise exception 'notification:site_limit';
  end if;

  -- Another run may have been first. Then there is nothing to do.
  update public.notification_people p set covered_until = p_upto
    where p.site = p_site and p.clerk_user_id = p_user and p.covered_until = p_covered_until;
  if not found then
    return null;
  end if;
  insert into public.notification_emails (site, clerk_user_id, stop_hash) values (p_site, p_user, p_stop_hash) returning id into claimed;
  return claimed;
end;
$$;

revoke execute on function public.notifications_waiting(text) from public, anon, authenticated;
revoke execute on function public.claim_notification(text, text, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.notifications_waiting(text) to service_role;
grant execute on function public.claim_notification(text, text, timestamptz, timestamptz, text) to service_role;

commit;
