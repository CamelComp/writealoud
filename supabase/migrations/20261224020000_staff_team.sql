-- =============================================================================
-- WriteAloud: the research team, invitations and the access log
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * INVITATIONS: an administrator makes a link that gives whoever accepts it a
--   role. Only the SHA-256 of the link's secret is stored (it has 256 random
--   bits, so a slow hash would add nothing): reading this table does not let
--   anyone in. A link works once, until it expires or is cancelled.
--
-- * NAMES: no e-mail is stored, so `profiles.staff_name` is how the team tells
--   its members apart. It is typed by the administrator who invites them, and
--   only people on the team have one.
--
-- * ACCESS LOG: who did what, to which participant or document, and when.
--   Never what the text said. It is append-only (a trigger refuses changes) and
--   has no foreign keys, so erasing a person or a document leaves the entry. It
--   keeps the name the member had at the time, and the participant's code.
--   `actor_id` is null for changes made with scripts/set_role.py.
--
-- * Plain Postgres, RLS on with no policies, as in the earlier migrations.
-- =============================================================================

alter table public.profiles
  add column staff_name text check (char_length(staff_name) between 1 and 80);

comment on column public.profiles.staff_name is
  'How the research team recognizes a member. Null for participants who never were on the team.';

create table public.staff_invites (
  id            uuid primary key default gen_random_uuid(),
  secret_hash   text not null unique,
  role          text not null check (role in ('researcher', 'admin')),
  name          text not null check (char_length(name) between 1 and 80),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,
  cancelled_at  timestamptz,
  accepted_at   timestamptz,
  accepted_by   uuid references public.profiles (id) on delete set null
);

comment on table public.staff_invites is
  'Links that give a role on the research team. Holds the hash of the secret, never the secret.';

create table public.access_log (
  id                bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  actor_id          uuid,
  actor_name        text,
  action            text not null,
  participant_code  text,
  document_id       uuid,
  subject_name      text,
  details           jsonb not null default '{}'::jsonb
);

comment on table public.access_log is
  'What the research team did with people''s data and roles. Append-only; never holds text a participant wrote.';
comment on column public.access_log.subject_name is
  'The team member or invitation the action is about.';

create or replace function public.refuse_change()
returns trigger
language plpgsql
as $$
begin
  raise exception '% is append-only', tg_table_name;
end;
$$;

create trigger access_log_append_only
  before update or delete on public.access_log
  for each row execute function public.refuse_change();

alter table public.staff_invites enable row level security;
alter table public.access_log    enable row level security;
