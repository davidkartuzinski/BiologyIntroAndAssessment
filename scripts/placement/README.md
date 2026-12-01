# Placement Test content (format `placement-chapter/v2`)

One JSON file per chapter: `placement-chNN.json` (chapters 01–21, matching the syllabus topics in `src/content/course.ts`).

- **Real chapter files and their images live in `content-private/placement/`** (git-ignored: each file contains the private answer keys). Put images next to the file, e.g. `content-private/placement/images/ch07/plate.jpg`, and refer to them as `"images/ch07/plate.jpg"`.
- Format and validator: `src/lib/placement/format.ts`. `placement-chapter.schema.json` is generated from it for editor checking (`npm run placement:schema`).
- Example: `sample/placement-ch07.sample.json` with two "[Sample]" questions and two placeholder images. Samples can be checked but never imported.

## Fields

Per question: `id` (`pt-chNN-qNN`, in order, never reused), `version`, `tier` (`core` | `supplement`), `type` (`definition` | `multiple_choice` | `written` | `first_principles` | `imagine_use`), `first_principles` (true/false; must be true for that type), `skill` (`recall` | `understanding` | `application` | `reasoning` | `data_handling` | `practical` | `vocabulary`), `syllabus_ref` (starts with the chapter number, e.g. `"7.2"`), `prompt`, optional `image`, `options` (multiple choice: 2–6, each text and/or image), optional `parts` (other types), `allow_dont_know` (default true — do not add an "I don't know" option yourself), and `private`.

Images: `{ "file", "alt", "credit"? }`. JPEG/PNG/WebP, at most 2 MB, alt text required. `credit` is `{ "original": true }` (shown as "Original diagram") or `{ "title", "author"?, "source_url" (https), "licence" }`.

`private` (reviewer-only, never shown to Lauren): `correct_option` (multiple choice only), `model_answer`, `key_points`, `misconceptions`, `descriptors` (`clear`, `developing`, `revisit`), `teaching_note`.

## Importing (branch only)

1. `.env.development.local` must contain `PLACEMENT_IMPORT_ALLOWED_HOST=<branch host>`. The importer reads only that file, refuses any other host, and always refuses production.
2. Dry run (writes nothing): `npm run placement:import -- content-private/placement/placement-ch07.json`
3. If the report is right, write: add `--apply`.

Changing anything in a question — wording, private fields, credits or an image — needs a higher `"version"`. Nothing is ever updated or deleted.
