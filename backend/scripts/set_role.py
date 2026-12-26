"""Gives a person a role. This is how the first administrator is made, and
the only way to make a developer or to change their role.

    uv run python scripts/set_role.py <Supabase user id> admin --name "Project lead"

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
from app.domain.team import LastAdministrator, TeamStore


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("user_id", type=UUID, help="the person's Supabase user id")
    parser.add_argument("role", choices=get_args(Role))
    parser.add_argument("--name", help="how the team recognizes them (up to 80 characters)")
    args = parser.parse_args()
    name = (args.name or "").strip() or None
    if name and len(name) > 80:
        parser.error("--name has more than 80 characters")

    settings = get_settings()
    if not settings.database_enabled:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 1
    # Never the whole string: it holds the password.
    host = urlsplit(settings.database_url.get_secret_value().strip()).hostname
    database = await Database.open(settings)
    try:
        return await set_role(database, args.user_id, args.role, str(host), name)
    except DatabaseUnavailable as exc:
        print(f"The database on {host} cannot be reached ({exc}).", file=sys.stderr)
        return 1
    finally:
        await database.close()


async def set_role(
    database: Database, user_id: UUID, role: Role, host: str, name: str | None = None
) -> int:
    profiles = ProfileStore(database)
    now = await profiles.role_of(user_id)
    known = await profiles.has_profile(user_id)
    print(f"Database: {host}\nPerson:   {user_id}")
    print(f"Role now: {now if known else 'no profile yet (counts as participant)'}")
    if known and now == role and not name:
        print("Nothing to change.")
        return 0
    print(f"New role: {role}" + (f', as "{name}"' if name else ""))
    if not known:
        print("A profile will be created. Check the id: the database cannot tell if it exists.")
    if input("Type yes to go on: ").strip().lower() != "yes":  # noqa: ASYNC250
        print("Nothing changed.")
        return 1
    try:
        await TeamStore(database).set_role_by_hand(user_id, role, name=name)
    except LastAdministrator:
        print("Nobody else can manage the team. Make another administrator first.", file=sys.stderr)
        return 1
    print("Done. It applies from their next request.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
