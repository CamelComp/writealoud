-- =============================================================================
-- WriteAloud: saved documents, with one text per intervention level and a trash
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * ONE TEXT PER LEVEL, NOT A HISTORY: the writing screen can show each
--   recording at more than one level (the one it was recorded at, plus each
--   level the person generates). `segment_texts` holds the current text of a
--   segment at each of its levels. Re-generating a level replaces its text;
--   nothing keeps older texts (version history is out of scope).
--
-- * `segments.ai_text` stays what the dictation session produced at the
--   segment's own level and is never rewritten afterwards, so the research
--   keeps the original output next to the metrics on the same row.
--
-- * `documents.levels` lists the levels the person has for the document, in the
--   order they got them; `documents.level` is the level on screen at the last
--   save. `documents.raw_transcript` / `ai_text` are kept as the joined text of
--   the segments (ai_text at `documents.level`) for quick reading.
--
-- * `documents.revision` grows on every change, so two tabs writing the same
--   document cannot overwrite each other without noticing.
--
-- * TRASH: deleting a document sets `deleted_at`. Its owner no longer sees it; an
--   administrator can recover it (set it back to null) until the backend erases
--   it, 30 days later.
--
-- * A profile is created by the backend with the person's first document, and its
--   id is their Supabase Auth user id. No e-mail is stored, and there is still no
--   reference to auth.users.
--
-- * The (document_id, position) uniqueness becomes DEFERRABLE so a save can
--   renumber the segments inside one transaction (after an undo, for example).
--
-- * Plain Postgres, RLS on with no policies, as in the earlier migrations.
-- =============================================================================

alter table public.documents
  add column levels   smallint[] not null default '{}'
    check (levels <@ array[1, 2, 3]::smallint[]),
  add column revision integer not null default 0 check (revision >= 0),
  add column deleted_at timestamptz;

comment on column public.documents.deleted_at is
  'When its owner deleted it. The backend erases the row 30 days later.';

comment on column public.documents.levels is
  'Intervention levels the person has for this document, in the order they got them.';
comment on column public.documents.revision is
  'Grows by one on every change to the document; used to detect concurrent writers.';

alter table public.segments
  add column incomplete boolean not null default false;

comment on column public.segments.incomplete is
  'The connection dropped mid-recording: the texts are what the browser had at that moment.';

alter table public.segments
  drop constraint segments_document_id_position_key,
  add constraint segments_document_id_position_key
    unique (document_id, position) deferrable initially deferred;

-- -----------------------------------------------------------------------------
-- segment_texts: the current text of each segment at each of its levels
-- -----------------------------------------------------------------------------
create table public.segment_texts (
  segment_id  uuid not null references public.segments (id) on delete cascade,
  level       smallint not null check (level between 1 and 3),
  text        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (segment_id, level)
);

comment on table public.segment_texts is
  'Edited text of a segment at one intervention level. One row per (segment, level); no history.';

create trigger segment_texts_set_updated_at
  before update on public.segment_texts
  for each row execute function public.set_updated_at();

-- Segments that already exist keep their AI text as the text at their own level.
insert into public.segment_texts (segment_id, level, text)
select id, level, ai_text from public.segments where ai_text is not null;

update public.documents d
set levels = coalesce(
  (select array_agg(distinct s.level order by s.level) from public.segments s
   where s.document_id = d.id),
  '{}');

alter table public.segment_texts enable row level security;
