-- 0009: Placement Test results are released per question.
--
-- Additive. Creates one table, one trigger function and its triggers. Changes
-- nothing existing; placement_chapter_releases (0008) is kept with its history
-- but no longer decides what the learner sees.
--
-- Rule (in app code, src/lib/placement/logic.ts): a placement result is shown
-- to the learner when her chapter is submitted and her latest attempt has a
-- review from David. David can withdraw it; the latest event wins, where a
-- review counts as "shown". Every event is a new row — nothing is edited or
-- deleted.
--
-- Security model (same as 0001-0008): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only. The trigger re-checks that
-- the actor is the learner's assigned, consented reviewer.

create table if not exists public.placement_result_visibility (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.question_attempts (id),
  event text not null check (event in ('withdrawn', 'shown')),
  changed_by text not null,
  changed_at timestamptz not null default now()
);
create index if not exists placement_result_visibility_attempt_idx
  on public.placement_result_visibility (attempt_id, changed_at desc);

alter table public.placement_result_visibility enable row level security;
revoke all on public.placement_result_visibility from anon, authenticated;

drop trigger if exists placement_result_visibility_immutable on public.placement_result_visibility;
create trigger placement_result_visibility_immutable before update or delete on public.placement_result_visibility
  for each row execute function public.prevent_history_change();

create or replace function public.check_placement_result_visibility()
returns trigger language plpgsql security invoker set search_path = public as $$
declare
  learner text;
  question text;
begin
  select clerk_user_id, question_id into learner, question from public.question_attempts where id = new.attempt_id;
  if question is null or question not like 'pt-%' then
    raise exception 'only Placement Test results can be withdrawn or shown';
  end if;
  if not public.placement_reviewer_may_act(new.changed_by, learner) then
    raise exception 'only her assigned reviewer can withdraw or show a result';
  end if;
  new.changed_at := now();
  return new;
end;
$$;
revoke execute on function public.check_placement_result_visibility() from public, anon, authenticated;

drop trigger if exists placement_result_visibility_check on public.placement_result_visibility;
create trigger placement_result_visibility_check before insert on public.placement_result_visibility
  for each row execute function public.check_placement_result_visibility();
