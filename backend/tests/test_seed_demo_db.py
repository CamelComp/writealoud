"""scripts/seed_demo.py, and the invented study it makes: whole for a developer who asks for it, and
nowhere in the real one."""

import asyncio
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import pytest

from app.core.config import Settings
from app.core.db import Database
from app.domain.exports import TABLES
from scripts.seed_demo import TUESDAY, Refused, address_of, participants, seed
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
        address_of(settings(f"postgresql://someone:hunter2@{server}/postgres"))
    assert "hunter2" not in str(refused.value)


def test_another_server_has_to_be_asked_for() -> None:
    live = "postgresql://someone:hunter2@db.example.supabase.co:5432/postgres"
    shown = address_of(settings(live, app_env="production"), remote=True)
    assert shown == "db.example.supabase.co:5432/postgres"
    for unclear in (
        f"{live}?host=other.example.com",
        "postgresql://a.com,b.com/x",
        "postgresql:///x",
    ):
        with pytest.raises(Refused):
            address_of(settings(unclear), remote=True)


def test_refuses_production_and_no_database() -> None:
    local = "postgresql://someone:hunter2@localhost:5432/writealoud"
    assert address_of(settings(local)) == "localhost:5432/writealoud"
    assert address_of(settings("postgresql://127.0.0.1/writealoud")) == "127.0.0.1/writealoud"
    for refused in (
        settings(local, app_env="production"),
        settings(f"{local}?host=db.example.com"),
        settings(""),
    ):
        with pytest.raises(Refused):
            address_of(refused)


def fill(db_settings: Settings) -> None:
    async def run() -> None:
        database = await Database.open(db_settings)
        try:
            await seed(database, datetime.now(UTC))
        finally:
            await database.close()

    asyncio.run(run())


def staff(client: DBClient, path: str, who: str = "dana", **params: Any) -> Any:
    response = client.get(f"/staff/{path}", params=params, headers=bearer(who))
    assert response.status_code == 200, f"{path}: {response.text}"
    return response.text if path.startswith("exports/") else response.json()


COSTS = {"since": "2020-01-01T00:00:00Z", "until": "2100-01-01T00:00:00Z"}


def everything(client: DBClient, who: str) -> dict[str, Any]:
    """Each page and file of the real study."""
    paths = ["overview", "dictations", "participants", "documents", "trash", "groups", "exports"]
    found = {path: staff(client, path, who) for path in paths}
    found |= {t: staff(client, f"exports/{t}", who, texts=True) for t in TABLES}
    return found | {"costs": staff(client, "costs", who, **COSTS)}


def test_fills_the_examples_and_can_run_again(db_client: DBClient, db_settings: Settings) -> None:
    set_role("dana", "developer")
    recording(document("ana"))  # someone real stays

    def counts() -> list[int]:
        tables = ("profiles", "documents", "segments", "events", "group_stays", "service_usage")
        return [rows(f"select count(*) as n from {t}")[0]["n"] for t in tables]

    fill(db_settings)
    first = counts()
    assert first[0] == len(participants()) + 2
    fill(db_settings)
    assert counts() == first

    overview = staff(db_client, "overview", examples=True)
    assert overview["totals"]["participants"] == 13  # one never recorded, and Ana is not here
    tuesday, friday = sorted(
        (g for g in overview["groups"] if g["id"]), key=lambda g: g["name"], reverse=True
    )
    assert (tuesday["totals"]["participants"], friday["totals"]["participants"]) == (6, 7)
    # More of the words stay in the group that records at Minimal.
    assert all(k["median"] is not None for k in tuesday["kept"][:1] + friday["kept"][2:])
    assert staff(db_client, "participants", examples=True)["total"] == len(participants())
    assert staff(db_client, "trash", examples=True)["total"] == 1
    assert staff(db_client, "dictations", examples=True)["total"] > 0
    assert staff(db_client, "costs", examples=True, **COSTS)["rows"]
    groups = staff(db_client, "groups", examples=True)["groups"]
    assert {g["name"]: g["members"] for g in groups} == {
        "Demo: Tuesday class": 6,
        "Demo: Friday class": 6,
    }
    assert len(staff(db_client, f"groups/{TUESDAY.id}", examples=True)["stays"]) == 7
    counted = staff(db_client, "exports", examples=True)
    for table in TABLES:
        response = db_client.get(
            f"/staff/exports/{table}", params={"examples": True}, headers=bearer("dana")
        )
        assert len(response.text.splitlines()) == counted[table] + 1
        assert f'"writealoud-demo-{table}.csv"' in response.headers["Content-Disposition"]


def test_the_real_study_is_the_same_with_and_without_examples(
    db_client: DBClient, db_settings: Settings
) -> None:
    set_role("dana", "developer")
    set_role("ada", "admin")
    recording(document("ana"))
    before = {who: everything(db_client, who) for who in ("dana", "ada")}
    fill(db_settings)
    assert {who: everything(db_client, who) for who in ("dana", "ada")} == before


def test_examples_are_only_read_and_leave_no_trace(
    db_client: DBClient, db_settings: Settings
) -> None:
    set_role("dana", "developer")
    fill(db_settings)
    found = staff(db_client, "documents", examples=True)["documents"][0]
    path = f"documents/{found['id']}"
    opened = staff(db_client, path, examples=True)
    level = opened["versions"][1]["id"]
    staff(db_client, f"{path}/comparison", before="said", after=level, examples=True)
    staff(db_client, "exports/documents", examples=True)
    assert rows("select count(*) as n from access_log")[0]["n"] == 0

    deleted = staff(db_client, "trash", examples=True)["documents"][0]["id"]
    group = f"groups/{TUESDAY.id}"
    code = {"code": found["participant_code"]}
    made = db_client.post("/staff/groups", json={"name": "Real"}, headers=bearer("dana"))
    # Asking for the examples changes nothing for the routes that write.
    for query in ("", "?examples=true"):
        for method, target, body in (
            ("GET", path if not query else f"documents/{uuid4()}", None),
            ("POST", f"trash/{deleted}/recover", None),
            ("PATCH", group, {"name": "Changed"}),
            ("POST", f"{group}/code", None),
            ("POST", f"{group}/participants", code),
            ("POST", f"groups/{made.json()['id']}/participants", code),
            ("DELETE", f"{group}/participants/{code['code']}", None),
        ):
            response = db_client.request(
                method, f"/staff/{target}{query}", json=body, headers=bearer("dana")
            )
            assert response.status_code == 404, f"{method} {target}{query}"
    # Nor can someone real enter an invented group.
    joining = db_client.post("/groups/join", json={"code": TUESDAY.code}, headers=bearer("ana"))
    assert joining.status_code == 404


def test_only_a_developer_sees_examples(db_client: DBClient) -> None:
    set_role("ada", "admin")
    set_role("rita", "researcher")
    paths = ["overview", "dictations", "participants", "documents", "groups", "exports"]
    paths += ["exports/events", f"groups/{TUESDAY.id}", f"documents/{uuid4()}"]
    for who in ("ada", "rita", "ana"):
        for path in paths + (["trash", "costs"] if who == "ada" else []):
            response = db_client.get(
                f"/staff/{path}", params={"examples": True, **COSTS}, headers=bearer(who)
            )
            assert response.status_code == 403, f"{who} {path}"
