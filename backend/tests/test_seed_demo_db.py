"""scripts/seed_demo.py: only on a local database, and what it makes shows in the staff area."""

import asyncio
from datetime import UTC, datetime
from typing import Any

import pytest

from app.core.config import Settings
from app.core.db import Database
from scripts.seed_demo import Refused, local_address, participants, seed
from tests.db import DBClient, bearer, rows, set_role
from tests.study import document, recording


def settings(url: str, **others: Any) -> Settings:
    return Settings(_env_file=None, database_url=url, **others)


@pytest.mark.parametrize(
    "server",
    [
        "db.example.supabase.co:5432",
        "aws-0.pooler.supabase.com",
        "localhost.example.com",
        "localhost,db.example.com",
        "localhost:5432,db.example.com:5432",
        "10.0.0.4",
        "",
    ],
)
def test_refuses_another_server(server: str) -> None:
    with pytest.raises(Refused) as refused:
        local_address(settings(f"postgresql://someone:hunter2@{server}/postgres"))
    assert "hunter2" not in str(refused.value)


def test_refuses_production_and_no_database() -> None:
    local = "postgresql://someone:hunter2@localhost:5432/writealoud"
    assert local_address(settings(local)) == "localhost:5432/writealoud"
    assert local_address(settings("postgresql://127.0.0.1/writealoud")) == "127.0.0.1/writealoud"
    for refused in (
        settings(local, app_env="production"),
        settings(f"{local}?host=db.example.com"),
        settings(""),
    ):
        with pytest.raises(Refused):
            local_address(refused)


def test_fills_the_staff_area_and_can_run_again(db_client: DBClient, db_settings: Settings) -> None:
    set_role("ada", "admin")
    recording(document("ana"))  # someone real stays

    async def fill() -> None:
        database = await Database.open(db_settings)
        try:
            await seed(database, datetime.now(UTC))
        finally:
            await database.close()

    def counts() -> list[int]:
        tables = ("profiles", "documents", "segments", "events", "group_stays", "service_usage")
        return [rows(f"select count(*) as n from {t}")[0]["n"] for t in tables]

    asyncio.run(fill())
    first = counts()
    assert first[0] == len(participants()) + 2
    asyncio.run(fill())
    assert counts() == first

    overview = db_client.get("/staff/overview", headers=bearer("ada")).json()
    tuesday, friday = sorted(
        (g for g in overview["groups"] if g["id"]), key=lambda g: g["name"], reverse=True
    )
    assert (tuesday["totals"]["participants"], friday["totals"]["participants"]) == (6, 7)
    # More of the words stay in the group that records at Minimal.
    assert all(k["median"] is not None for k in tuesday["kept"][:1] + friday["kept"][2:])
    assert db_client.get("/staff/trash", headers=bearer("ada")).json()["total"] == 1
