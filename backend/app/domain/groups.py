"""Study groups: a class, a pilot, a condition. They classify participants and nothing else.

- Someone is in one group at most. Entering another ends the stay in the first, and stays are kept:
  what a person recorded belongs to the group they were in at that moment.
- A participant joins with a short code the team gives them, after reading the group's name. The
  code opens nothing. A code that does not work always gets the same answer, and only so many are
  taken in an hour.
- The team can put someone in and take them out, by participant code; that is in the access log.
"""

import re
import secrets
from datetime import timedelta
from uuid import UUID

from app.core.db import Database
from app.domain.access_log_types import Entry
from app.domain.group_types import (
    CodeRefused,
    Group,
    GroupNotFound,
    Joining,
    OnTheTeam,
    OpenedGroup,
    ParticipantNotFound,
    TooManyTries,
)
from app.repositories import access_log
from app.repositories import groups as repo

ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
"""Without look-alikes: no 0 or O, no 1, I or L."""
CODE_LENGTH = 6
MAX_MISSES = 10
MISSES_WITHIN = timedelta(hours=1)


def new_code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))


def clean_code(typed: str) -> str:
    """As people type it: in lower case, with spaces or hyphens."""
    return re.sub(r"[\s-]", "", typed).upper()


class GroupStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    # --- the team -------------------------------------------------------------------------

    async def groups(self, *, examples: bool = False) -> list[Group]:
        async with self._db.connection() as conn:
            return await repo.groups(conn, examples=examples)

    async def open(self, group_id: UUID, *, examples: bool = False) -> OpenedGroup:
        """Raises GroupNotFound."""
        async with self._db.connection() as conn:
            group = await repo.group(conn, group_id, examples=examples)
            if group is None:
                raise GroupNotFound
            return OpenedGroup(group, await repo.stays(conn, group_id))

    async def create(self, actor: UUID, *, name: str, description: str) -> Group:
        """Raises GroupNameTaken."""
        async with self._db.connection() as conn, conn.transaction():
            group_id = await repo.create(
                conn, name=name, description=description, code=new_code(), by=actor
            )
            group = await repo.group(conn, group_id)
        assert group is not None
        return group

    async def change(
        self,
        group_id: UUID,
        *,
        name: str | None = None,
        description: str | None = None,
        open_: bool | None = None,
        another_code: bool = False,
    ) -> Group:
        """Only what is given. The old code stops working at once. Raises GroupNotFound,
        GroupNameTaken."""
        async with self._db.connection() as conn, conn.transaction():
            code = new_code() if another_code else None
            if not await repo.change(
                conn, group_id, name=name, description=description, code=code, open_=open_
            ):
                raise GroupNotFound
            group = await repo.group(conn, group_id)
        assert group is not None
        return group

    async def add(self, actor: UUID, group_id: UUID, participant: str) -> str | None:
        """Puts a participant in; the name of the group they left for it, if any. Raises
        GroupNotFound, ParticipantNotFound."""
        async with self._db.connection() as conn, conn.transaction():
            group = await repo.group(conn, group_id)
            if group is None:
                raise GroupNotFound
            user_id = await repo.find_participant(conn, participant)
            if user_id is None:
                raise ParticipantNotFound
            before = await repo.group_of(conn, user_id)
            if before and before[0] == group_id:
                return None
            await repo.leave(conn, user_id)
            await repo.enter(conn, user_id, group_id, by_team=True)
            left = before[1] if before else None
            await access_log.append(
                conn,
                Entry(
                    "participant_added",
                    actor,
                    participant_code=participant,
                    details={"group": group.name, "left": left},
                ),
            )
            return left

    async def remove(self, actor: UUID, group_id: UUID, participant: str) -> None:
        """Raises ParticipantNotFound, also for someone who is not in this group."""
        async with self._db.connection() as conn, conn.transaction():
            user_id = await repo.find_participant(conn, participant)
            group = await repo.group_of(conn, user_id) if user_id else None
            if user_id is None or group is None or group[0] != group_id:
                raise ParticipantNotFound
            await repo.leave(conn, user_id)
            await access_log.append(
                conn,
                Entry(
                    "participant_removed",
                    actor,
                    participant_code=participant,
                    details={"group": group[1]},
                ),
            )

    # --- the participant ------------------------------------------------------------------

    async def mine(self, user_id: UUID) -> str | None:
        """The name of the group they are in."""
        async with self._db.connection() as conn:
            group = await repo.group_of(conn, user_id)
            return group[1] if group else None

    async def join(self, user_id: UUID, typed: str, *, confirmed: bool) -> Joining:
        """What the code would do; with `confirmed`, does it. Raises CodeRefused, TooManyTries,
        OnTheTeam."""
        async with self._db.connection() as conn:
            async with conn.transaction():
                if await repo.lock_person(conn, user_id) != "participant":
                    raise OnTheTeam
                # Checked before the code, so a right one is not told apart either.
                if await repo.misses(conn, user_id, within=MISSES_WITHIN) >= MAX_MISSES:
                    raise TooManyTries
                group = await repo.open_group_with(conn, clean_code(typed))
                if group is None:
                    await repo.add_miss(conn, user_id)
                else:
                    before = await repo.group_of(conn, user_id)
                    if confirmed and (before is None or before[0] != group[0]):
                        await repo.leave(conn, user_id)
                        await repo.enter(conn, user_id, group[0], by_team=False)
                    return Joining(group=group[1], leaves=before[1] if before else None)
            raise CodeRefused  # after the miss is written
