-- =============================================================================
-- WriteAloud: study groups
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * A group only classifies participants (a class, a pilot, a condition). Being
--   in one, or knowing its code, gives access to nothing.
--
-- * HISTORY: a stay has a beginning and an end, and is never rewritten. What a
--   person recorded belongs to the group they were in at that moment, so moving
--   someone does not change the past.
--
-- * JOIN CODE: short and stored as it is, because the team has to read it out.
--   `closed_at` stops it from working. Wrong codes are counted per person, to
--   slow down guessing.
--
-- * Plain Postgres, RLS on with no policies, as in the earlier migrations.
-- =============================================================================

create table public.study_groups (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 80),
  description  text not null default '' check (char_length(description) <= 500),
  join_code    text not null unique,
  closed_at    timestamptz,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create unique index study_groups_name_key on public.study_groups (lower(name));

comment on table public.study_groups is 'Groups of participants, made by the research team.';
comment on column public.study_groups.name is
  'Participants see it before they join, so it must not say the condition of the study.';
comment on column public.study_groups.description is 'For the team only.';
comment on column public.study_groups.closed_at is
  'Since when the join code does not work. The team can still add people.';

create table public.group_stays (
  id         bigint generated always as identity primary key,
  group_id   uuid not null references public.study_groups (id) on delete restrict,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  left_at    timestamptz check (left_at >= joined_at),
  by_team    boolean not null
);

comment on table public.group_stays is
  'Who was in which group, and when. One open stay at a time for each person.';
comment on column public.group_stays.by_team is
  'True when the team put them in; false when they used the join code.';

create unique index group_stays_one_open_idx on public.group_stays (user_id) where left_at is null;
create index group_stays_user_idx on public.group_stays (user_id, joined_at);
create index group_stays_group_idx on public.group_stays (group_id);

create table public.group_code_misses (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);

comment on table public.group_code_misses is
  'Join codes that did not work, by person, for an hour. Never the code.';

create index group_code_misses_user_idx on public.group_code_misses (user_id);

alter table public.study_groups      enable row level security;
alter table public.group_stays       enable row level security;
alter table public.group_code_misses enable row level security;
