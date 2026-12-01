-- 0007: reply threads between the learner and her reviewer, one per learner and question.
--
-- Additive only: creates two new tables, one trigger function and their triggers.
-- It does not alter or delete any existing table, row, attempt, review or history.
-- (Numbered 0007 so it is not confused with the one-off maintenance script 0006.)
--
-- A reply is NOT an answer: these tables are separate from question_attempts,
-- human_reviews and answer_drafts, and nothing here references the queue or
-- review status.
--
-- Security model (same as 0001–0005): RLS is enabled with NO policies, and
-- anon/authenticated privileges are revoked, so browser keys can read or write
-- nothing. All access goes through server code with the service role, after
-- checking the Clerk identity, role and reviewer assignment. The insert trigger
-- below re-checks the sender at the database level as a second line of defence.

create table if not exists public.answer_replies (
  id uuid primary key default gen_random_uuid(),
  learner_clerk_user_id text not null,
  question_id text not null check (question_id ~ '^[a-z0-9-]{1,64}$'),
  sender_clerk_user_id text not null,
  sender_role text not null check (sender_role in ('learner', 'reviewer')),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  -- The submitted attempt that was on screen when the reply was sent (context only; null before any submission).
  attempt_id uuid references public.question_attempts (id),
  created_at timestamptz not null default now(),
  -- A learner can only write as herself, in her own thread; a reviewer never writes as the learner.
  constraint answer_replies_sender_matches_role check (
    (sender_role = 'learner' and sender_clerk_user_id = learner_clerk_user_id)
    or (sender_role = 'reviewer' and sender_clerk_user_id <> learner_clerk_user_id)
  )
);
create index if not exists answer_replies_thread_idx
  on public.answer_replies (learner_clerk_user_id, question_id, created_at);

-- When each person last opened each thread. Only drives the "new reply" indicator.
create table if not exists public.reply_reads (
  clerk_user_id text not null,
  learner_clerk_user_id text not null,
  question_id text not null,
  last_read_at timestamptz not null,
  primary key (clerk_user_id, learner_clerk_user_id, question_id)
);

alter table public.answer_replies enable row level security;
alter table public.reply_reads enable row level security;
revoke all on public.answer_replies from anon, authenticated;
revoke all on public.reply_reads from anon, authenticated;

-- Database-level checks on every new reply, even from the service role.
create or replace function public.check_answer_reply()
returns trigger language plpgsql as $$
declare consented boolean;
begin
  if new.sender_role = 'reviewer' then
    if not exists (
      select 1 from public.reviewer_assignments
      where reviewer_clerk_user_id = new.sender_clerk_user_id
        and learner_clerk_user_id = new.learner_clerk_user_id
    ) then
      raise exception 'reviewer is not assigned to this learner';
    end if;
    select granted into consented from public.consent_records
      where clerk_user_id = new.learner_clerk_user_id and kind = 'reviewer_access'
      order by recorded_at desc limit 1;
    if consented is not true then
      raise exception 'learner has not consented to reviewer access';
    end if;
  end if;
  if new.attempt_id is not null and not exists (
    select 1 from public.question_attempts
    where id = new.attempt_id
      and clerk_user_id = new.learner_clerk_user_id
      and question_id = new.question_id
  ) then
    raise exception 'attempt does not belong to this thread';
  end if;
  new.created_at := now(); -- the server clock, never a client-supplied time
  return new;
end;
$$;

drop trigger if exists answer_replies_check on public.answer_replies;
create trigger answer_replies_check before insert on public.answer_replies
  for each row execute function public.check_answer_reply();

-- Sent replies are permanent history: no editing, no deleting (function from 0002).
drop trigger if exists answer_replies_immutable on public.answer_replies;
create trigger answer_replies_immutable before update or delete on public.answer_replies
  for each row execute function public.prevent_history_change();
