"""Gives a person a role. This is how the first administrator is made.

    uv run python scripts/set_role.py <Supabase user id> admin

Works on the database in `DATABASE_URL` (the environment or `backend/.env`). Shows what will
change and asks first. The user id is in the Supabase dashboard, under Authentication → Users.
The same in SQL: docs/deployment.md.
"""

import argparse
import asyncio
import sys
from pathlib import Path
from typing import get_args
from urllib.parse import urlsplit
from uuid import UUID

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run from anywhere

from app.core.config import get_settings
from app.core.db import Database, DatabaseUnavailable
from app.domain.profiles import ProfileStore
from app.domain.roles import Role


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("user_id", type=UUID, help="the person's Supabase user id")
    parser.add_argument("role", choices=get_args(Role))
    args = parser.parse_args()

    settings = get_settings()
    if not settings.database_enabled:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 1
    # Never the whole string: it holds the password.
    host = urlsplit(settings.database_url.get_secret_value().strip()).hostname
    database = await Database.open(settings)
    try:
        return await set_role(ProfileStore(database), args.user_id, args.role, str(host))
    except DatabaseUnavailable as exc:
        print(f"The database on {host} cannot be reached ({exc}).", file=sys.stderr)
        return 1
    finally:
        await database.close()


async def set_role(profiles: ProfileStore, user_id: UUID, role: Role, host: str) -> int:
    now = await profiles.role_of(user_id)
    known = await profiles.has_profile(user_id)
    print(f"Database: {host}\nPerson:   {user_id}")
    print(f"Role now: {now if known else 'no profile yet (counts as participant)'}")
    if known and now == role:
        print("Nothing to change.")
        return 0
    print(f"New role: {role}")
    if not known:
        print("A profile will be created. Check the id: the database cannot tell if it exists.")
    if input("Type yes to go on: ").strip().lower() != "yes":  # noqa: ASYNC250
        print("Nothing changed.")
        return 1
    await profiles.set_role(user_id, role)
    print("Done. It applies from their next request.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
