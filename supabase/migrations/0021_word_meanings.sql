-- 0021: several meanings for one word in the glossary.
--
-- Run after 0020 and BEFORE deploying the code that uses it. The code from
-- before this change keeps working once it is applied. Safe to run twice.
-- No existing word or meaning is changed or deleted.
--
-- glossary_entries.definition stays the first meaning of a word.
-- other_meanings: a list of {"definition": "...", "from": "lesson-id"}. "from" is
-- the lesson that gave the meaning, so that a new version of that lesson
-- replaces its own meaning and no other. A meaning a person wrote has no "from".
-- definition_from: the same for the first meaning.
--
-- A word may now stand in the glossary of several subjects, each with its own
-- meanings, such as "root" in Biology and in Mathematics. Inside one subject it
-- still stands only once.

begin;

alter table public.glossary_entries
  add column if not exists other_meanings jsonb not null default '[]' check (jsonb_typeof(other_meanings) = 'array' and pg_column_size(other_meanings) < 100000),
  add column if not exists definition_from text check (char_length(definition_from) between 1 and 80);

create unique index if not exists glossary_entries_subject_term_unique
  on public.glossary_entries (subject, lower(btrim(term)));
drop index if exists public.glossary_entries_term_unique;

commit;
