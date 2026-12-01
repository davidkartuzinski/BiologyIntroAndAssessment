-- 0010: Placement Test chapters are visible per learner, hidden by default.
--
-- Additive. Creates one table, one trigger function and its triggers. Changes
-- nothing existing.
--
-- Rule (in app code): a learner sees a Placement Test chapter only when the
-- latest row for (learner, chapter) says visible = true. No row = hidden. So a
-- chapter can be imported and checked by the reviewer before any learner sees
-- it, and switched on for one learner (e.g. a test learner) without anyone
-- else seeing it. The Placement Test menu item is hidden for a learner until
-- at least one chapter is visible to her.
--
-- Append-only: switching off adds a row with visible = false; nothing is
-- edited or deleted.
--
-- Security model (same as 0001-0009): RLS on, NO policies, browser privileges
-- revoked; server code with the service role only. The trigger re-checks that
-- the actor is the learner's assigned, consented reviewer (the same check as
-- placement_chapter_releases and placement_result_visibility, from 0008).

create table if not exists public.placement_chapter_visibility (
  id uuid primary key default gen_random_uuid(),
  learner_clerk_user_id text not null,
  chapter integer not null check (chapter between 1 and 21),
  visible boolean not null,
  changed_by text not null,
  changed_at timestamptz not null default now()
);
create index if not exists placement_chapter_visibility_idx
  on public.placement_chapter_visibility (learner_clerk_user_id, chapter, changed_at desc);

alter table public.placement_chapter_visibility enable row level security;
revoke all on public.placement_chapter_visibility from anon, authenticated;

drop trigger if exists placement_chapter_visibility_immutable on public.placement_chapter_visibility;
create trigger placement_chapter_visibility_immutable before update or delete on public.placement_chapter_visibility
  for each row execute function public.prevent_history_change();

create or replace function public.check_placement_chapter_visibility()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not public.placement_reviewer_may_act(new.changed_by, new.learner_clerk_user_id) then
    raise exception 'only her assigned reviewer can show or hide a chapter';
  end if;
  new.changed_at := now();
  return new;
end;
$$;
revoke execute on function public.check_placement_chapter_visibility() from public, anon, authenticated;

drop trigger if exists placement_chapter_visibility_check on public.placement_chapter_visibility;
create trigger placement_chapter_visibility_check before insert on public.placement_chapter_visibility
  for each row execute function public.check_placement_chapter_visibility();
