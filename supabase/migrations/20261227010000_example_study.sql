-- =============================================================================
-- WriteAloud: an invented study, apart from the real one
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * APART BY DEFAULT: invented participants have a role of their own. Every query
--   of the study asks for `role = 'participant'`, so one that knows nothing of
--   the examples leaves them out. Nobody signs in with this role.
--
-- * GROUPS AND COSTS are not read through a participant's role, so they carry a
--   mark. The join code of an invented group does not work.
--
-- * Only backend/scripts/seed_demo.py writes any of it, and only the `developer`
--   role may see it (backend/app/domain/roles.py).
-- =============================================================================

alter table public.profiles
  drop constraint profiles_role_check,
  add constraint profiles_role_check
    check (role in ('participant', 'researcher', 'admin', 'developer', 'demo_participant'));

alter table public.study_groups  add column demo boolean not null default false;
alter table public.service_usage add column demo boolean not null default false;

comment on column public.study_groups.demo is 'Invented, from scripts/seed_demo.py.';
comment on column public.service_usage.demo is
  'Invented, from scripts/seed_demo.py: nothing was used or spent.';
