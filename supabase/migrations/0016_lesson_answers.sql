-- 0016: lets a student send an answer from a published lesson for grading.
--
-- Run after 0015 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
-- No existing row is changed or deleted.
--
-- A sent answer is a normal row in question_attempts, so it gets the same
-- permanent history, reviews and "new feedback" marks as every other answer.
-- Two new, empty columns say which saved lesson version and which activity it
-- answers. The grader then always sees the wording and the written answer that
-- belong to that version.
--
-- Its question_id is "ls-" and 40 characters made from the subject, lesson and
-- question ID, because question IDs are only unique inside one lesson.

begin;

alter table public.question_attempts add column if not exists lesson_draft_id uuid references public.lesson_drafts (id);
alter table public.question_attempts add column if not exists lesson_block_id text;
create index if not exists question_attempts_lesson_draft on public.question_attempts (lesson_draft_id) where lesson_draft_id is not null;

alter table public.question_attempts drop constraint if exists question_attempts_lesson;
alter table public.question_attempts add constraint question_attempts_lesson check (
  (lesson_draft_id is null) = (lesson_block_id is null)
  and (lesson_draft_id is not null) = (question_id like 'ls-%')
);

-- "Support used" is not asked in lessons. The introductory assessment must still have it.
alter table public.question_attempts drop constraint if exists question_attempts_assistance_required;
alter table public.question_attempts add constraint question_attempts_assistance_required
  check (assistance is not null or question_id like 'pt-%' or question_id like 'ls-%');

-- Only a lesson that students can read right now can be answered.
create or replace function public.check_lesson_attempt()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if not exists (
    select 1 from public.lesson_drafts draft
    join public.published_lessons shown
      on shown.site = draft.site and shown.subject = draft.subject and shown.lesson_id = draft.content_id and shown.version = draft.version
    where draft.id = new.lesson_draft_id and draft.kind = 'lesson'
  ) then
    raise exception 'this lesson version is not open to students';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_lesson_attempt() from public, anon, authenticated;

drop trigger if exists question_attempts_lesson_check on public.question_attempts;
create trigger question_attempts_lesson_check before insert on public.question_attempts
  for each row when (new.lesson_draft_id is not null) execute function public.check_lesson_attempt();

commit;
