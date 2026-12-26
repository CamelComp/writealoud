"""Study groups: joining with a code, the history of stays, and groups compared by hand."""

import csv
import io
import json
from datetime import timedelta
from typing import Any
from uuid import uuid4

import pytest

from app.domain.groups import MAX_MISSES
from tests.db import DBClient, bearer, rows, set_role, sql, user_id
from tests.study import DAY, code_of, days, document, person, recording


@pytest.fixture
def client(db_client: DBClient) -> DBClient:
    set_role("rita", "researcher")
    return db_client


def staff(client: DBClient, method: str, path: str = "", expect: int = 200, **body: Any) -> Any:
    response = client.request(
        method, f"/staff/groups{path}", json=body or None, headers=bearer("rita")
    )
    assert response.status_code == expect, response.text
    return response.json() if response.content else None


def make(client: DBClient, name: str) -> dict[str, Any]:
    made: dict[str, Any] = staff(client, "POST", expect=201, name=name, description="Pilot")
    return made


def use(client: DBClient, who: str, code: str, step: str = "join") -> tuple[int, Any]:
    response = client.post(f"/groups/{step}", json={"code": code}, headers=bearer(who))
    return response.status_code, response.json()


def stay(name: str, group: str, since: Any, until: Any = None) -> None:
    person(name)
    sql(
        "insert into group_stays (user_id, group_id, joined_at, left_at, by_team) "
        "values ($1, $2, $3, $4, true)",
        user_id(name),
        group,
        since,
        until,
    )


# --- the participant ----------------------------------------------------------------------


def test_joining_with_a_code(client: DBClient) -> None:
    group = make(client, "Tuesday class")
    typed = f" {group['join_code'][:3].lower()}-{group['join_code'][3:]} "
    # Reading what it is changes nothing.
    assert use(client, "ana", typed, "check") == (200, {"group": "Tuesday class", "leaves": None})
    assert client.get("/groups/mine", headers=bearer("ana")).json() == {"group": None}
    assert use(client, "ana", typed) == (200, {"group": "Tuesday class", "leaves": None})
    assert client.get("/groups/mine", headers=bearer("ana")).json() == {"group": "Tuesday class"}
    # Again is the same as once.
    assert use(client, "ana", typed)[0] == 200
    [found] = staff(client, "GET", f"/{group['id']}")["stays"]
    assert (found["participant_code"], found["by_team"], found["left_at"]) == (
        code_of("ana"),
        False,
        None,
    )


def test_one_group_at_a_time_and_the_past_is_kept(client: DBClient) -> None:
    first, second = make(client, "A"), make(client, "B")
    use(client, "ana", first["join_code"])
    assert use(client, "ana", second["join_code"], "check")[1] == {"group": "B", "leaves": "A"}
    use(client, "ana", second["join_code"])
    [old] = staff(client, "GET", f"/{first['id']}")["stays"]
    [new] = staff(client, "GET", f"/{second['id']}")["stays"]
    assert old["left_at"] == new["joined_at"]
    assert [g["members"] for g in staff(client, "GET")["groups"]] == [1, 0]


def test_codes_that_do_not_work_all_look_the_same(client: DBClient) -> None:
    closed, changed = make(client, "Closed"), make(client, "Changed")
    staff(client, "PATCH", f"/{closed['id']}", open=False)
    new = staff(client, "POST", f"/{changed['id']}/code")
    assert new["join_code"] != changed["join_code"]
    refused = (404, {"detail": "code_refused"})
    for code in ("ABCDEF", closed["join_code"], changed["join_code"], "-", "'; drop", "Closed"):
        assert use(client, "ana", code, "check") == refused
        assert use(client, "ben", code) == refused
    assert use(client, "ana", new["join_code"])[0] == 200
    staff(client, "PATCH", f"/{closed['id']}", open=True)
    assert use(client, "ana", closed["join_code"])[0] == 200


def test_tries_are_limited_for_each_person(client: DBClient) -> None:
    group = make(client, "A")
    for _ in range(MAX_MISSES):
        assert use(client, "ana", "WRONG2", "check")[0] == 404
    # A right code is not told apart either.
    assert use(client, "ana", group["join_code"]) == (429, {"detail": "too_many_tries"})
    assert use(client, "ben", group["join_code"])[0] == 200
    sql("update group_code_misses set created_at = now() - interval '61 minutes'")
    assert use(client, "ana", group["join_code"])[0] == 200
    assert rows("select 1 from group_code_misses") == []


def test_a_code_opens_nothing(client: DBClient) -> None:
    group = make(client, "A")
    use(client, "ana", group["join_code"])
    assert client.get("/me", headers=bearer("ana")).json()["role"] == "participant"
    assert client.get("/staff/groups", headers=bearer("ana")).status_code == 403
    assert client.post("/groups/join", json={"code": group["join_code"]}).status_code == 401
    assert use(client, "rita", group["join_code"]) == (409, {"detail": "on_the_team"})


# --- the team -----------------------------------------------------------------------------


def test_the_team_adds_and_removes_by_code_and_it_is_logged(client: DBClient) -> None:
    first, second = make(client, "A"), make(client, "B")
    ana = person("ana")
    add = f"/{first['id']}/participants"
    assert staff(client, "POST", add, code=ana.lower()) == {"left": None}
    assert staff(client, "POST", add, code=ana) == {"left": None}  # already there: not logged again
    assert staff(client, "POST", f"/{second['id']}/participants", code=ana) == {"left": "A"}
    staff(client, "DELETE", f"{add}/{ana}", expect=404)  # not in this one any more
    staff(client, "DELETE", f"/{second['id']}/participants/{ana}", expect=204)
    log = rows("select action, participant_code, details::text as d from access_log order by id")
    assert [(r["action"], r["participant_code"], json.loads(r["d"])) for r in log] == [
        ("participant_added", ana, {"group": "A", "left": None}),
        ("participant_added", ana, {"group": "B", "left": "A"}),
        ("participant_removed", ana, {"group": "B"}),
    ]
    for unknown in ("P-22222222", code_of("rita")):
        staff(client, "POST", add, expect=404, code=unknown)
    staff(client, "POST", f"/{uuid4()}/participants", expect=404, code=ana)


def test_names_are_not_repeated(client: DBClient) -> None:
    make(client, "Tuesday")
    other = make(client, "Friday")
    assert staff(client, "POST", expect=409, name=" tuesday ") == {"detail": "name_taken"}
    staff(client, "PATCH", f"/{other['id']}", expect=409, name="Tuesday")
    staff(client, "POST", expect=422, name="  ")
    changed = staff(client, "PATCH", f"/{other['id']}", description="")
    assert (changed["name"], changed["description"]) == ("Friday", "")


# --- the numbers --------------------------------------------------------------------------


def ask(client: DBClient, path: str, **params: Any) -> Any:
    response = client.get(f"/staff{path}", params=params, headers=bearer("rita"))
    assert response.status_code == 200, response.text
    return response


def test_two_groups_compared_by_hand(client: DBClient) -> None:
    a, b = make(client, "A")["id"], make(client, "B")["id"]
    # A: three people keep 50%, 100% and 25% of their words. B: one keeps all.
    for name, text in (("ana", "a b"), ("ben", "a b c d"), ("cy", "a")):
        stay(name, a, DAY)
        recording(document(name), "a b c d", {1: text}, at=DAY + days(1), latency_ms=300)
    stay("dee", b, DAY)
    recording(document("dee"), "a b", {1: "a b"}, at=DAY + days(1), speech_ms=30_000)
    recording(document("eve"), at=DAY + days(1))  # in no group
    # Ana moves to B, and records there.
    sql("update group_stays set left_at = $1 where user_id = $2", DAY + days(5), user_id("ana"))
    stay("ana", b, DAY + days(5))
    for _ in range(2):
        recording(document("ana"), "a b c d", {1: "a"}, at=DAY + days(6))

    first, second, none = ask(client, "/overview").json()["groups"]
    assert (first["name"], second["name"], none["name"]) == ("A", "B", None)
    assert first["totals"] == {
        "participants": 3,
        "documents": 3,
        "recordings": 3,
        "speech_ms": 180_000,
        "untimed": 0,
    }
    assert first["kept"][0] == {
        "level": 1,
        "sample": 3,
        "median": 0.5,
        "low": 0.375,
        "high": 0.75,
    }
    assert (first["recordings_each"], first["editing_ms"]) == (1, 300)
    assert second["totals"]["participants"] == 2
    assert (second["totals"]["recordings"], second["totals"]["speech_ms"]) == (3, 150_000)
    assert second["kept"][0]["sample"] == 2
    assert second["kept"][0]["median"] is None  # two people are too few
    assert none["totals"]["participants"] == 1

    # One group, on every screen the same.
    for group, documents, recordings in ((a, 3, 3), (b, 3, 3)):
        overview = ask(client, "/overview", group=group).json()
        assert overview["groups"] == []
        assert overview["totals"]["recordings"] == recordings
        assert ask(client, "/documents", group=group).json()["total"] == documents
        assert ask(client, "/exports", group=group).json()["recordings"] == recordings
    people = ask(client, "/participants", group=a, sort="code").json()["participants"]
    assert {p["code"] for p in people} == {code_of(n) for n in ("ana", "ben", "cy")}
    # The list says the group of now.
    assert {p["code"]: p["group"] for p in people}[code_of("ana")] == "B"


def test_changing_group_does_not_change_the_past(client: DBClient) -> None:
    a, b = make(client, "A"), make(client, "B")
    stay("ana", a["id"], DAY)
    recording(document("ana"), at=DAY + days(1))
    before = ask(client, "/overview", group=a["id"]).json()
    use(client, "ana", b["join_code"])
    assert ask(client, "/overview", group=a["id"]).json() == before
    assert ask(client, "/overview", group=b["id"]).json()["totals"]["recordings"] == 0


def test_the_files_say_the_group_of_the_moment(client: DBClient) -> None:
    a = make(client, "=A")["id"]
    stay("ana", a, DAY, DAY + days(2))
    opened = document("ana")
    recording(opened, at=DAY + days(1))
    recording(opened, at=DAY + days(2))  # the instant they left: outside
    sql(
        "insert into events (user_id, type, created_at) values ($1, 'clear', $2)",
        user_id("ana"),
        DAY + timedelta(hours=1),
    )

    def groups_in(table: str, **params: Any) -> list[str]:
        text = ask(client, f"/exports/{table}", **params).content.decode("utf-8-sig")
        return [row["group"] for row in csv.DictReader(io.StringIO(text, newline=""))]

    assert groups_in("recordings") == groups_in("measures") == ["'=A", ""]
    assert groups_in("documents") == groups_in("events") == ["'=A"]
    assert groups_in("recordings", group=a) == ["'=A"]
