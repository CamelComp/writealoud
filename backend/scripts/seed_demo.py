"""Writes the invented study that a developer sees in the research area, apart from the real one.

    uv run python scripts/seed_demo.py             # a database on this computer
    uv run python scripts/seed_demo.py --remote    # any other, the one of the live site included

Works on the database in `DATABASE_URL` (the environment or `backend/.env`), with every migration
applied. Without `--remote` it refuses any server but this computer, and `APP_ENV=production`. It
adds invented participants, two groups, texts, usage events and use of services, all from the last
60 days, and asks first. Running it again brings the dates up to today: it replaces what it made and
touches nothing else.

Everything is marked as invented (role `demo_participant`, or the column `demo`), so no number, list
or file of the real study has it. Only the role `developer` may see it: scripts/set_role.py.
"""

import argparse
import asyncio
import json
import random
import sys
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit
from uuid import NAMESPACE_DNS, UUID, uuid5

import asyncpg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run from anywhere

from app.core.config import Settings, get_settings
from app.core.db import Database, DatabaseUnavailable
from app.domain.events import CATALOG
from app.domain.prices import Price
from app.repositories import events as events_repo
from app.repositories.events import EventRow

LOCAL = ("localhost", "127.0.0.1", "[::1]")
DAYS = 60
MODEL = "demo-editor"
PRICES = {
    MODEL: Price(input=Decimal(1), output=Decimal(4)),
    "demo-speech": Price(audio_hour=Decimal("0.4")),
}
"""Invented, like everything here."""

# What was said, and the text at each level.
SAID: tuple[tuple[str, str, str, str], ...] = (
    (
        "um so today I want to write about the the garden near my school\n"
        "it has like many old trees and people sit there to to read",
        "So today I want to write about the garden near my school. It has many old trees and "
        "people sit there to read.",
        "Today I want to write about the garden near my school. It has many old trees, and people "
        "sit there to read.",
        "I want to write about the garden near my school, where people read under many old trees.",
    ),
    (
        "the experiment uh it did not work the first time because the water was too cold\n"
        "so we we heated it and then you know the salt dissolved",
        "The experiment, it did not work the first time because the water was too cold. So we "
        "heated it and then the salt dissolved.",
        "The experiment did not work the first time because the water was too cold. We heated it, "
        "and then the salt dissolved.",
        "The experiment failed at first because the water was too cold. Once we heated it, the "
        "salt dissolved.",
    ),
    (
        "I think public libraries are important because um not everybody can can buy books\n"
        "and also it is a quiet place I mean at home there is always noise",
        "I think public libraries are important because not everybody can buy books. And also it "
        "is a quiet place, at home there is always noise.",
        "I think public libraries are important because not everybody can buy books. They are also "
        "quiet, and at home there is always noise.",
        "Public libraries matter: not everybody can buy books, and at home there is always noise.",
    ),
    (
        "my grandmother she makes bread every Sunday\n"
        "uh when I was little I I used to wake up because of the smell",
        "My grandmother, she makes bread every Sunday. When I was little I used to wake up because "
        "of the smell.",
        "My grandmother makes bread every Sunday. When I was little, I used to wake up because of "
        "the smell.",
        "My grandmother bakes bread every Sunday, and as a child I woke up to the smell.",
    ),
    (
        "in the last chapter the the author says that the city changed\n"
        "but he does not say um why and I think that is a problem",
        "In the last chapter the author says that the city changed. But he does not say why, and I "
        "think that is a problem.",
        "In the last chapter, the author says that the city changed, but he does not say why. I "
        "think that is a problem.",
        "In the last chapter, the author says the city changed but never explains why, which I "
        "find a problem.",
    ),
)
TITLES = ("", "Garden", "Lab report", "Libraries", "Sunday bread", "Reading notes")


@dataclass(frozen=True)
class DemoGroup:
    name: str
    description: str
    code: str
    levels: tuple[int, int, int]
    """How often its people record at each level."""

    @property
    def id(self) -> UUID:
        return uuid5(NAMESPACE_DNS, f"group.{self.code}.demo.invalid")


TUESDAY = DemoGroup("Demo: Tuesday class", "Invented. Mostly Minimal.", "DEMA23", (7, 2, 1))
FRIDAY = DemoGroup("Demo: Friday class", "Invented. Mostly Maximum.", "DEMB45", (1, 3, 6))


@dataclass(frozen=True)
class Demo:
    """One participant: how much they use it, and the groups they were in, as (group, from, until)
    in days since the beginning."""

    number: int
    recordings: int
    stays: list[tuple[DemoGroup, int, int | None]] = field(default_factory=list)

    @property
    def id(self) -> UUID:
        return uuid5(NAMESPACE_DNS, f"participant-{self.number}.demo.invalid")

    def group_on(self, day: float) -> DemoGroup | None:
        for group, start, end in self.stays:
            if start <= day and (end is None or day < end):
                return group
        return None


def participants() -> list[Demo]:
    return [
        *(Demo(n, 6 + n, [(TUESDAY, 0, None)]) for n in range(1, 6)),
        *(Demo(n, 16 - n, [(FRIDAY, 0, None)]) for n in range(6, 11)),
        Demo(11, 14, [(TUESDAY, 0, 30), (FRIDAY, 30, None)]),  # changed group halfway
        Demo(12, 8, [(FRIDAY, 0, 20)]),  # left
        Demo(13, 5),  # in no group
        Demo(14, 0, [(TUESDAY, 0, None)]),  # never recorded
    ]


class Refused(Exception):
    """This is not a database to fill with invented people."""


def address_of(settings: Settings, *, remote: bool = False) -> str:
    """The server and database, without the password. Raises Refused."""
    if settings.app_env == "production" and not remote:
        raise Refused("APP_ENV is production. If that is what you want, add --remote.")
    if not settings.database_enabled:
        raise Refused("DATABASE_URL is not set.")
    url = urlsplit(settings.database_url.get_secret_value().strip())
    server = url.netloc.rpartition("@")[2]
    # The whole of it, so a list of servers does not pass; and a query can name another one.
    host = server if server.endswith("]") else server.rpartition(":")[0] or server
    # What is shown before asking must be the server that is used.
    if not host or "," in server or "host" in url.query.lower():
        raise Refused("DATABASE_URL does not name one server.")
    if host not in LOCAL and not remote:
        raise Refused("DATABASE_URL is not on this computer. If that is right, add --remote.")
    return f"{server}{url.path}"


async def seed(database: Database, now: datetime) -> None:
    """All or nothing."""
    chance = random.Random(7)  # the same study every time
    began = now - timedelta(days=DAYS)
    people = participants()
    async with database.connection() as conn, conn.transaction():
        ids = [person.id for person in people]
        await conn.execute("delete from service_usage where demo")
        await conn.execute("delete from profiles where id = any($1::uuid[])", ids)
        for group in (TUESDAY, FRIDAY):
            await conn.execute(
                """
                insert into study_groups (id, name, description, join_code, created_at, demo)
                values ($1, $2, $3, $4, $5, true)
                on conflict (id) do update set created_at = excluded.created_at, demo = true
                """,
                group.id,
                group.name,
                group.description,
                group.code,
                began,
            )
        for person in people:
            await conn.execute(
                "insert into profiles (id, role, created_at) values ($1, 'demo_participant', $2)",
                person.id,
                began,
            )
            for group, start, end in person.stays:
                await conn.execute(
                    """
                    insert into group_stays (group_id, user_id, joined_at, left_at, by_team)
                    values ($1, $2, $3, $4, $5)
                    """,
                    group.id,
                    person.id,
                    began + timedelta(days=start),
                    None if end is None else began + timedelta(days=end),
                    start > 0,
                )
            await _write_texts(conn, person, began, chance)


def _by_document(person: Demo, chance: random.Random) -> Iterator[list[float]]:
    """The days of their recordings, a few to a document."""
    days = sorted(chance.uniform(0.2, DAYS - 0.2) for _ in range(person.recordings))
    while days:
        size = chance.randint(1, 4)
        yield days[:size]
        days = days[size:]


async def _write_texts(
    conn: asyncpg.Connection, person: Demo, began: datetime, chance: random.Random
) -> None:
    events: list[EventRow] = []
    for number, days in enumerate(_by_document(person, chance)):
        document_id = uuid5(person.id, f"document {number}")
        at = [began + timedelta(days=day) for day in days]
        # One of them is in the trash, where no list or chart counts it.
        trashed = person.number == 1 and number == 0
        said, texts, used = [], [], set[int]()
        await conn.execute(
            """
            insert into documents (id, user_id, title, created_at, updated_at, deleted_at)
            values ($1, $2, $3, $4, $5, $6)
            """,
            document_id,
            person.id,
            chance.choice(TITLES),
            at[0],
            at[-1],
            datetime.now(UTC) if trashed else None,
        )
        events.append(_event("document_created", at[0], document_id))
        level = 1
        for position, (day, moment) in enumerate(zip(days, at, strict=True)):
            group = person.group_on(day)
            level = chance.choices((1, 2, 3), group.levels if group else (1, 1, 1))[0]
            passage = chance.choice(SAID)
            speech_ms = len(passage[0].split()) * chance.randint(380, 620)
            latency = chance.randint(700, 1500) + 250 * level + (chance.random() < 0.05) * 6000
            made = {level} | ({chance.randint(1, 3)} if chance.random() < 0.3 else set())
            used |= made
            said.append(passage[0])
            texts.append(passage[level])
            segment_id = uuid5(document_id, f"recording {position}")
            await conn.execute(
                """
                insert into segments (id, document_id, position, raw_transcript, ai_text, level,
                                      created_at, asr_model, llm_model, prompt_version,
                                      speech_duration_ms, asr_latency_ms, llm_latency_ms)
                values ($1, $2, $3, $4, $5, $6::smallint, $7, 'demo-speech', $8,
                        'level-' || $6 || '.demo', $9, $10, $11)
                """,
                segment_id,
                document_id,
                position,
                passage[0],
                passage[level],
                level,
                moment,
                MODEL,
                speech_ms,
                chance.randint(150, 450),
                latency,
            )
            await conn.executemany(
                """
                insert into segment_texts (segment_id, level, text, llm_model, prompt_version)
                values ($1, $2::smallint, $3, $4, 'level-' || $2 || '.demo')
                """,
                [(segment_id, each, passage[each], MODEL) for each in sorted(made)],
            )
            events += _recording(document_id, moment, level, speech_ms, "stopped")
            for other in made - {level}:
                events.append(
                    _event(
                        "version_generated",
                        moment + timedelta(minutes=1),
                        document_id,
                        level=other,
                        ok=True,
                        latency_ms=latency,
                        chars_in=len(passage[0]),
                        chars_out=len(passage[other]),
                    )
                )
            if chance.random() < 0.15:  # one that was not saved
                outcome = chance.choice(("cancelled", "failed", "disconnected"))
                later = moment + timedelta(minutes=2)
                events += _recording(document_id, later, level, 6000, outcome)
            await _use(conn, person.id, moment, speech_ms, latency, len(passage[0]) // 4 + 400)
        if chance.random() < 0.4:
            events.append(
                _event("text_copied", at[-1] + timedelta(minutes=5), document_id, level=level)
            )
        await conn.execute(
            """
            update documents set raw_transcript = $2, ai_text = $3, level = $4, levels = $5
            where id = $1
            """,
            document_id,
            "\n".join(said),
            " ".join(texts),
            level,
            sorted(used),
        )
    if events:
        await events_repo.insert(conn, person.id, events)


def _event(type_: str, at: datetime, document_id: UUID, **payload: Any) -> EventRow:
    """Checked against the catalog, as in the app."""
    checked = CATALOG[type_].payload.model_validate(payload)
    return EventRow(type_, document_id, checked.model_dump(mode="json"), at)


def _recording(
    document_id: UUID, at: datetime, level: int, speech_ms: int, outcome: str
) -> list[EventRow]:
    start = at - timedelta(milliseconds=speech_ms)
    return [
        _event("dictation_started", start, document_id, level=level, saved=True),
        _event(
            "dictation_ended", at, document_id, level=level, outcome=outcome, speech_ms=speech_ms
        ),
    ]


async def _use(
    conn: asyncpg.Connection,
    user_id: UUID,
    at: datetime,
    speech_ms: int,
    latency_ms: int,
    tokens: int,
) -> None:
    for service, model, duration, audio, given, taken in (
        ("asr", "demo-speech", speech_ms, speech_ms, None, None),
        ("llm", MODEL, latency_ms, None, tokens, tokens // 6),
    ):
        price = PRICES[model]
        await conn.execute(
            """
            insert into service_usage (created_at, user_id, guest, service, provider, model, origin,
                                       outcome, duration_ms, audio_ms, input_tokens, output_tokens,
                                       price, cost_usd, demo)
            values ($1, $2, false, $3, 'demo', $4, 'dictation', 'done', $5, $6, $7, $8, $9::jsonb,
                    $10, true)
            """,
            at,
            user_id,
            service,
            model,
            duration,
            audio,
            given,
            taken,
            json.dumps(price.model_dump(mode="json", exclude_none=True)),
            price.cost(
                input_tokens=given, output_tokens=taken, audio_ms=audio, duration_ms=duration
            ),
        )


async def main() -> int:
    parser = argparse.ArgumentParser(description="Writes the invented study.")
    parser.add_argument("--remote", action="store_true", help="a database not on this computer")
    remote = parser.parse_args().remote
    settings = get_settings()
    try:
        address = address_of(settings, remote=remote)
    except Refused as exc:
        print(exc, file=sys.stderr)
        return 1
    print(f"Database: {address}")
    print(f"{len(participants())} invented participants and 2 groups will be added or replaced.")
    if input("Type yes to go on: ").strip().lower() != "yes":  # noqa: ASYNC250
        print("Nothing changed.")
        return 1
    database = await Database.open(settings)
    try:
        await seed(database, datetime.now(UTC))
    except DatabaseUnavailable as exc:
        print(f"The database cannot be reached ({exc}).", file=sys.stderr)
        return 1
    except (asyncpg.UndefinedTableError, asyncpg.UndefinedColumnError, asyncpg.CheckViolationError):
        print(
            "The database is not up to date. Apply every file in supabase/migrations/ first.",
            file=sys.stderr,
        )
        return 1
    finally:
        await database.close()
    print("Done. To see it, give yourself a role: scripts/set_role.py <your user id> developer")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
