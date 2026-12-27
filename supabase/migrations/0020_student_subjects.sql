-- 0020: the subjects each student may study.
--
-- Run after 0019 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied, except that a student
-- without a subject can no longer send answers for grading in it. Safe to run
-- twice.
--
-- student_subjects: one row per student. An Administrator sets the subjects on
-- the People page, and a student can ask for another one. No row means no
-- subjects. The students who are on the site today get Biology, which is all
-- there is to read today, so nothing changes for them.
--
-- glossary_entries.subject: the subject a word belongs to, so that a student
-- finds only the words of their own subjects. Every word so far is Biology.
--
-- The database itself also checks the subject when a lesson answer is sent and
-- when a Live Coach is asked, and leaves other students out of the emails about
-- lessons. lesson_image_open says whether a student may see an uploaded picture.
--
-- Security model (same as 0001-0019): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only.

begin;

-- Only the first run looks for the students of today. A later one must not hand out subjects.
do $$
begin
  if to_regclass('public.student_subjects') is not null then
    return;
  end if;
  create table public.student_subjects (
    site text not null default 'lauren-studies' check (site ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    clerk_user_id text not null check (char_length(clerk_user_id) between 1 and 200),
    subjects text[] not null default '{}' check (cardinality(subjects) <= 50 and array_position(subjects, null) is null),
    -- What the student asked for and an Administrator has not decided yet.
    asked text[] not null default '{}' check (cardinality(asked) <= 50 and array_position(asked, null) is null),
    updated_by text,
    updated_at timestamptz not null default now(),
    primary key (site, clerk_user_id)
  );
  insert into public.student_subjects (clerk_user_id, subjects)
    select learner_clerk_user_id, array['biology'] from public.reviewer_assignments
    union
    select clerk_user_id, array['biology'] from public.question_attempts;
end;
$$;

alter table public.student_subjects enable row level security;
revoke all on public.student_subjects from anon, authenticated;
grant select, insert, update, delete on public.student_subjects to service_role;

alter table public.glossary_entries add column if not exists subject text not null default 'biology' check (subject ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

create or replace function public.student_may_study(p_site text, p_user text, p_subject text)
returns boolean language sql stable security invoker set search_path = public as $$
  select exists (select 1 from public.student_subjects s where s.site = p_site and s.clerk_user_id = p_user and p_subject = any (s.subjects));
$$;

-- Only a lesson that this student can read right now can be answered.
create or replace function public.check_lesson_attempt()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not exists (
    select 1 from public.lesson_drafts draft
    join public.published_lessons shown
      on shown.site = draft.site and shown.subject = draft.subject and shown.lesson_id = draft.content_id and shown.version = draft.version
    where draft.id = new.lesson_draft_id and draft.kind = 'lesson'
      and public.student_may_study(draft.site, new.clerk_user_id, draft.subject)
  ) then
    raise exception 'this lesson version is not open to this student';
  end if;
  return new;
end;
$$;

-- Beside check_coach_invitation (0017), which checks everything else.
create or replace function public.check_coach_invitation_subject()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not public.student_may_study(new.site, new.student_id, new.subject) then
    raise exception 'coach:lesson_closed';
  end if;
  return new;
end;
$$;
drop trigger if exists coach_invitations_subject on public.coach_invitations;
create trigger coach_invitations_subject before insert on public.coach_invitations
  for each row execute function public.check_coach_invitation_subject();

-- An uploaded picture is open to a student when it is in a lesson they can read now.
create or replace function public.lesson_image_open(p_site text, p_user text, p_image uuid)
returns boolean language sql stable security invoker set search_path = public as $$
  select exists (
    select 1 from public.published_lessons shown
    where shown.site = p_site and public.student_may_study(p_site, p_user, shown.subject)
      and position('/api/lesson-images/' || p_image::text in shown.content::text) > 0
  );
$$;

-- The same as in 0019, except that news about lessons and tests goes only to students of the subject.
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
    -- A lesson that this student can read now, in a version they could not read before.
    select p.clerk_user_id, 'lessons', l.published_at,
      jsonb_build_object('title', l.title, 'subject', l.subject, 'id', l.lesson_id, 'revised', earlier.version is not null)
    from people p
    join public.published_lessons l on l.site = p.site
    left join lateral (
      select max(e.version) as version from public.lesson_publications e
      where e.site = l.site and e.subject = l.subject and e.lesson_id = l.lesson_id and e.visible and e.changed_at <= p.since
    ) earlier on true
    where p.role = 'student' and p.lessons and l.published_at > p.since and l.published_at <= p.upto
      and public.student_may_study(p.site, p.clerk_user_id, l.subject)
      and l.version > coalesce(earlier.version, 0)

    union all
    -- A Placement Test chapter that was opened for this student.
    select p.clerk_user_id, 'chapters', v.changed_at, null
    from people p
    join public.placement_chapter_visibility v on v.learner_clerk_user_id = p.clerk_user_id
    where p.role = 'student' and p.lessons and v.visible and v.changed_at > p.since and v.changed_at <= p.upto
      and public.student_may_study(p.site, p.clerk_user_id, 'biology')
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

revoke execute on function public.student_may_study(text, text, text) from public, anon, authenticated;
revoke execute on function public.check_lesson_attempt() from public, anon, authenticated;
revoke execute on function public.check_coach_invitation_subject() from public, anon, authenticated;
revoke execute on function public.lesson_image_open(text, text, uuid) from public, anon, authenticated;
revoke execute on function public.notifications_waiting(text) from public, anon, authenticated;
grant execute on function public.student_may_study(text, text, text) to service_role;
grant execute on function public.lesson_image_open(text, text, uuid) to service_role;
grant execute on function public.notifications_waiting(text) to service_role;

commit;
