-- =============================================================================
-- WriteAloud: the admin role, and a code that stands for each participant
-- =============================================================================
-- Decisions recorded here on purpose:
--
-- * ROLES: `participant` (everyone who signs up), `researcher` and `admin` (the
--   research team). What each may do is not in the database: it is one table in
--   the backend (backend/app/domain/roles.py). The backend reads the role from
--   here on every request, never from the sign-in token.
--
-- * PARTICIPANT CODE: the team knows a participant only by a random code with no
--   meaning, such as P-7K3QX9MD. It never changes, so files exported on
--   different days can be joined. Neither the e-mail (which is not stored) nor
--   the Supabase user id is shown.
--
-- * Plain Postgres, RLS on with no policies, as in the earlier migrations.
-- =============================================================================

alter table public.profiles
  drop constraint profiles_role_check,
  add constraint profiles_role_check check (role in ('participant', 'researcher', 'admin'));

-- 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L): about 40 bits.
create or replace function public.new_participant_code()
returns text
language sql
volatile
as $$
  select 'P-' || string_agg(
    substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + (get_byte(b, i) % 31), 1), '' order by i)
  from (select decode(md5(gen_random_uuid()::text), 'hex') as b) as r,
       generate_series(0, 7) as i;
$$;

-- A volatile default is evaluated for each row, so existing profiles get a code of their own.
alter table public.profiles
  add column participant_code text not null default public.new_participant_code(),
  add constraint profiles_participant_code_key unique (participant_code);

comment on column public.profiles.participant_code is
  'Random code the research team sees instead of the person. Never changes.';

create or replace function public.keep_participant_code()
returns trigger
language plpgsql
as $$
begin
  if new.participant_code is distinct from old.participant_code then
    raise exception 'participant_code never changes';
  end if;
  return new;
end;
$$;

create trigger profiles_keep_participant_code
  before update on public.profiles
  for each row execute function public.keep_participant_code();
