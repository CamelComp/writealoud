-- =============================================================================
-- WriteAloud: developers by invitation
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * BY INVITATION TOO: whoever manages the team, an administrator or a developer,
--   may invite a developer. Replaces the decision of 20261226010000. Who may
--   remove one is in backend/app/domain/team.py.
-- =============================================================================

alter table public.staff_invites
  drop constraint staff_invites_role_check,
  add constraint staff_invites_role_check
    check (role in ('researcher', 'admin', 'developer'));
