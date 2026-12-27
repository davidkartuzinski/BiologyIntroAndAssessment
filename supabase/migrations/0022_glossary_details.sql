-- 0022: more about each word in the glossary, and where lessons teach it.
--
-- Run after 0021 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
-- No existing word, meaning or lesson is changed or deleted.
--
-- glossary_entries.details: {"examples": [...], "note": "...", "image": {...}} for the
-- first meaning. The other meanings hold the same fields in other_meanings.
-- origin: where the word comes from, such as "From the Greek for spider."
-- reviewed_at: when an Administrator last said that the word is right. Empty means
-- not yet. Publishing a lesson that brings the word a new meaning empties it.
--
-- word_places lists where lessons teach a word: in the newest saved version of each
-- lesson, and in the version students read now. taught_words gives every such word
-- once. p_patterns names the Teaching Patterns that define words in props.terms, so
-- that a later pattern needs no new script.
--
-- lesson_image_open now also opens a picture in the glossary of the student's subjects.

begin;

alter table public.glossary_entries
  add column if not exists details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and pg_column_size(details) < 20000),
  add column if not exists origin text check (char_length(origin) between 1 and 300),
  add column if not exists reviewed_at timestamptz;

create or replace function public.lesson_words(p_site text, p_patterns text[])
returns table (subject text, lesson_id text, title text, version integer, newest boolean, shown boolean, section_title text, block_id text, pattern text, term jsonb, word text)
language sql stable security invoker set search_path = public as $$
  with newest as (
    select distinct on (draft.subject, draft.content_id) draft.id
    from public.lesson_drafts draft
    where draft.site = p_site and draft.kind = 'lesson'
    order by draft.subject, draft.content_id, draft.version desc
  ), chosen as (
    select draft.id, draft.subject, draft.content_id, draft.title, draft.version, draft.content,
      draft.id in (select newest.id from newest) as newest,
      exists (
        select 1 from public.published_lessons shown
        where shown.site = draft.site and shown.subject = draft.subject and shown.lesson_id = draft.content_id and shown.version = draft.version
      ) as shown
    from public.lesson_drafts draft
    where draft.site = p_site and draft.kind = 'lesson'
  )
  select chosen.subject, chosen.content_id, chosen.title, chosen.version, chosen.newest, chosen.shown,
    section.value ->> 'title', block.value ->> 'id', block.value ->> 'pattern', term.value,
    lower(regexp_replace(btrim(term.value ->> 'term'), '\s+', ' ', 'g'))
  from chosen
  cross join lateral jsonb_array_elements(chosen.content -> 'sections') with ordinality section(value, place)
  cross join lateral jsonb_array_elements(section.value -> 'blocks') with ordinality block(value, place)
  cross join lateral jsonb_array_elements(case when jsonb_typeof(block.value #> '{props,terms}') = 'array' then block.value #> '{props,terms}' else '[]'::jsonb end) term(value)
  where (chosen.newest or chosen.shown)
    and block.value ->> 'type' = 'teaching-pattern' and block.value ->> 'pattern' = any (p_patterns)
  order by chosen.subject, chosen.title, chosen.version desc, section.place, block.place;
$$;

create or replace function public.word_places(p_site text, p_subject text, p_words text[], p_patterns text[])
returns table (lesson_id text, title text, version integer, newest boolean, shown boolean, section_title text, block_id text, pattern text, term jsonb)
language sql stable security invoker set search_path = public as $$
  select place.lesson_id, place.title, place.version, place.newest, place.shown, place.section_title, place.block_id, place.pattern, place.term
  from public.lesson_words(p_site, p_patterns) place
  where place.subject = p_subject and place.word = any (p_words);
$$;

-- One value, because a list of rows is cut off at a thousand.
create or replace function public.taught_words(p_site text, p_patterns text[])
returns jsonb language sql stable security invoker set search_path = public as $$
  select coalesce(jsonb_object_agg(per_subject.subject, per_subject.words), '{}'::jsonb)
  from (select place.subject, jsonb_agg(distinct place.word) as words from public.lesson_words(p_site, p_patterns) place group by place.subject) per_subject;
$$;

create or replace function public.lesson_image_open(p_site text, p_user text, p_image uuid)
returns boolean language sql stable security invoker set search_path = public as $$
  select exists (
    select 1 from public.published_lessons shown
    where shown.site = p_site and public.student_may_study(p_site, p_user, shown.subject)
      and position('/api/lesson-images/' || p_image::text in shown.content::text) > 0
  ) or exists (
    select 1 from public.glossary_entries entry
    where entry.active and public.student_may_study(p_site, p_user, entry.subject)
      and position('/api/lesson-images/' || p_image::text in entry.details::text || entry.other_meanings::text) > 0
  );
$$;

revoke execute on function public.lesson_words(text, text[]) from public, anon, authenticated;
revoke execute on function public.word_places(text, text, text[], text[]) from public, anon, authenticated;
revoke execute on function public.taught_words(text, text[]) from public, anon, authenticated;
revoke execute on function public.lesson_image_open(text, text, uuid) from public, anon, authenticated;
grant execute on function public.lesson_words(text, text[]) to service_role;
grant execute on function public.word_places(text, text, text[], text[]) to service_role;
grant execute on function public.taught_words(text, text[]) to service_role;
grant execute on function public.lesson_image_open(text, text, uuid) to service_role;

commit;
