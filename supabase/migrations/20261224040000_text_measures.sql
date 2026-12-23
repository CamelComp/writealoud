-- The word measures of each edited text against its transcript, kept so the overview does not count
-- the whole study again each time. Only a cache: it can be emptied at any moment.

create table public.text_measures (
  segment_id           uuid not null,
  level                smallint not null,
  calculation          smallint not null,
  text_updated_at      timestamptz not null,
  words_before         integer not null,
  words_after          integer not null,
  kept                 integer not null,
  sentences_after      integer not null,
  hesitations_before   integer not null,
  hesitations_removed  integer not null,
  primary key (segment_id, level),
  foreign key (segment_id, level)
    references public.segment_texts (segment_id, level) on delete cascade
);

comment on table public.text_measures is
  'Cache of docs/analysis-measures.md for each (segment, level). Counts only, never text.';
comment on column public.text_measures.calculation is
  'Version of the calculation (domain/text_compare.py). A row of another version is worked out again.';
comment on column public.text_measures.text_updated_at is
  'segment_texts.updated_at when it was counted. The row is out of date when they differ.';

alter table public.text_measures enable row level security;
