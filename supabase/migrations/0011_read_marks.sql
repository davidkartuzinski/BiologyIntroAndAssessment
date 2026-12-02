-- 0011: "Mark as read" history for the Placement Test (reviewer and learner).
--
-- Additive. Creates one table, one trigger function and its triggers. Changes
-- nothing existing and touches no attempt, review, reply or other history.
--
-- Why a new table is needed (the existing ones do not fit):
--   * Nothing records that the reviewer has read a new answer. feedback_views
--     can only point at human_reviews (foreign key), not at attempts.
--   * reply_reads keeps ONE row per person and thread and moves it forward in
--     place (an upsert), so it is not an append-only history and cannot say
--     "unread" again.
--   * feedback_views has one row per person and review (primary key), so it
--     cannot record "mark as unread" or read again later.
-- The old tables stay as they are and are still read: an item with no row here
-- falls back to them, so things already seen before this change stay read.
--
-- Rule (in app code): for each person and item, the latest row wins
-- ('read' or 'unread'). No row = the old record decides (or "new").
-- item_kind: 'answer' = a submitted attempt (reviewer), 'result' = a human
-- review (learner), 'reply' = a message from the other person (both).
--
-- Append-only: nothing is edited or deleted; marking unread adds a row.
--
-- Security model (same as 0001-0010): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only. The trigger re-checks that
-- the person is the learner herself or her assigned, consented reviewer.

create table if not exists public.read_marks (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null,
  learner_clerk_user_id text not null,
  item_kind text not null check (item_kind in ('answer', 'result', 'reply')),
  item_id uuid not null,
  state text not null check (state in ('read', 'unread')),
  created_at timestamptz not null default now()
);
create index if not exists read_marks_person_idx
  on public.read_marks (clerk_user_id, learner_clerk_user_id, created_at);

alter table public.read_marks enable row level security;
revoke all on public.read_marks from anon, authenticated;

drop trigger if exists read_marks_immutable on public.read_marks;
create trigger read_marks_immutable before update or delete on public.read_marks
  for each row execute function public.prevent_history_change();

create or replace function public.check_read_mark()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.clerk_user_id <> new.learner_clerk_user_id
     and not public.placement_reviewer_may_act(new.clerk_user_id, new.learner_clerk_user_id) then
    raise exception 'only the learner or her assigned reviewer can mark items read';
  end if;
  new.created_at := now(); -- the server clock, never a client-supplied time
  return new;
end;
$$;
revoke execute on function public.check_read_mark() from public, anon, authenticated;

drop trigger if exists read_marks_check on public.read_marks;
create trigger read_marks_check before insert on public.read_marks
  for each row execute function public.check_read_mark();
