-- =============================================================================
-- WriteAloud: the developer role
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * ROLE: `developer` is who runs the site. They may do all an administrator may
--   (backend/app/domain/roles.py), and like the rest of the team their texts are
--   not study data: every query of the study asks for `role = 'participant'`.
--
-- * NOT BY INVITATION: staff_invites.role still accepts only `researcher` and
--   `admin`. backend/scripts/set_role.py is the only way to give this role.
-- =============================================================================

alter table public.profiles
  drop constraint profiles_role_check,
  add constraint profiles_role_check
    check (role in ('participant', 'researcher', 'admin', 'developer'));
