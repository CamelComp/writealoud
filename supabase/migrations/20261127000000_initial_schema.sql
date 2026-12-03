-- =============================================================================
-- WriteAloud: initial schema
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * NO AUDIO: no column, table or bucket stores audio. Audio is processed in
--   memory by the backend and discarded. Only text and metrics are persisted.
--
-- * NO VERSION HISTORY: `documents` keeps only the current state
--   (raw_transcript, ai_text, edited_text). There is no versions table.
--
-- * RLS NOT YET TIED TO auth.uid(): login may end up outside Supabase
--   (e.g. a provider chosen for the study), so `profiles.id` does NOT reference
--   `auth.users` and there are no policies based on auth.uid().
--   To keep the tables off the public API (PostgREST with the anon key), RLS is
--   ENABLED with NO POLICIES: anon/authenticated can neither read nor write.
--   All access goes through the FastAPI backend with the secret key (bypasses RLS).
--   Once the login model is decided, add the policies in a new migration.
--
-- * Plain Postgres: no unusual extensions and no Edge Functions, so the schema
--   runs on any Postgres (e.g. Cloud SQL) if the project leaves Supabase.
-- =============================================================================

-- gen_random_uuid() is built into Postgres 13+.

-- -----------------------------------------------------------------------------
-- Automatic updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key default gen_random_uuid(),
  role        text not null default 'participant'
              check (role in ('participant', 'researcher')),
  created_at  timestamptz not null default now()
);

comment on table public.profiles is
  'People in the study. Does not reference auth.users: login may live outside Supabase.';

-- -----------------------------------------------------------------------------
-- documents
-- -----------------------------------------------------------------------------
create table public.documents (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  title           text not null default '',
  language        text not null default 'en',
  level           smallint not null default 1 check (level between 1 and 3),
  style           text,
  raw_transcript  text not null default '',
  ai_text         text not null default '',
  edited_text     text,  -- null until the first manual edit
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on column public.documents.level is
  'LLM intervention level: 1 = punctuation only, 2 = grammar, 3 = restructuring. Never changes the meaning.';
comment on column public.documents.edited_text is
  'Text after the person''s manual edits. Null until they edit anything.';

create index documents_user_id_idx on public.documents (user_id);

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- segments: each spoken segment, with what the ASR and the LLM produced, plus metrics
-- -----------------------------------------------------------------------------
create table public.segments (
  id                  uuid primary key default gen_random_uuid(),
  document_id         uuid not null references public.documents (id) on delete cascade,
  position            integer not null check (position >= 0),
  raw_transcript      text not null,
  ai_text             text,
  level               smallint not null check (level between 1 and 3),
  style               text,
  language            text not null default 'en',
  asr_model           text,
  llm_model           text,
  prompt_version      text,
  speech_duration_ms  integer check (speech_duration_ms >= 0),
  asr_latency_ms      integer check (asr_latency_ms >= 0),
  llm_latency_ms      integer check (llm_latency_ms >= 0),
  created_at          timestamptz not null default now(),
  unique (document_id, position)
);

comment on table public.segments is
  'Spoken segments of a document. Stores only text and metrics, never audio.';

-- -----------------------------------------------------------------------------
-- events: interaction log for the research
-- -----------------------------------------------------------------------------
create table public.events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references public.profiles (id) on delete cascade,
  document_id  uuid references public.documents (id) on delete cascade,
  type         text not null,
  payload      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create index events_user_id_created_at_idx on public.events (user_id, created_at);
create index events_document_id_created_at_idx on public.events (document_id, created_at);
create index events_type_idx on public.events (type);

-- -----------------------------------------------------------------------------
-- RLS enabled with no policies (see header): only the secret key has access.
-- -----------------------------------------------------------------------------
alter table public.profiles  enable row level security;
alter table public.documents enable row level security;
alter table public.segments  enable row level security;
alter table public.events    enable row level security;
