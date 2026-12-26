"""What a developer writes is nowhere in the study."""

from typing import Any

from app.domain.exports import TABLES
from tests.db import DBClient, bearer, set_role, sql, user_id
from tests.study import DAY, code_of, days, document, recording


def write(who: str, group: str) -> list[str]:
    """A bit of everything the study counts: the ids of the document kept and of the one deleted."""
    kept, deleted = document(who, title="Kept"), document(who, title="Gone", deleted_at=DAY)
    for at in (DAY, DAY + days(1)):
        recording(kept, "um a b c", {1: "a b c.", 3: "A b."}, at=at)
    recording(deleted)
    for kind, payload in (
        ("document_opened", "{}"),
        ("dictation_ended", '{"level": 1, "outcome": "completed", "speech_ms": 5}'),
    ):
        sql(
            "insert into events (user_id, document_id, type, payload, created_at) "
            "values ($1, $2, $3, $4::text::jsonb, $5)",
            user_id(who),
            kept,
            kind,
            payload,
            DAY,
        )
    sql(
        "insert into group_stays (user_id, group_id, joined_at, by_team) values ($1, $2, $3, true)",
        user_id(who),
        group,
        DAY - days(1),
    )
    return [str(kept), str(deleted)]


def study(client: DBClient, group: str) -> dict[str, Any]:
    """Every page and file with the study's data, as a developer gets them."""
    paths = ["overview", "dictations", "participants", "documents", "trash", "groups"]
    paths += [f"groups/{group}", "exports", *(f"exports/{table}?texts=true" for table in TABLES)]
    found = {}
    for path in paths:
        response = client.get(f"/staff/{path}", headers=bearer("dana"))
        assert response.status_code == 200, f"{path}: {response.text}"
        found[path] = response.text if "?" in path else response.json()
    return found


def test_a_developer_is_not_in_the_study(db_client: DBClient) -> None:
    set_role("dana", "developer")
    made = db_client.post(
        "/staff/groups", json={"name": "A", "description": ""}, headers=bearer("dana")
    )
    assert made.status_code == 201, made.text
    group = made.json()["id"]
    write("ana", group)
    before = study(db_client, group)
    assert before["participants"]["total"] == before["documents"]["total"] == 1
    assert len(before["trash"]["documents"]) == 1

    kept, deleted = write("dana", group)
    assert study(db_client, group) == before
    for method, path in (
        ("GET", f"documents/{kept}"),
        ("GET", f"documents/{kept}/comparison?before=1&after=3"),
        ("POST", f"trash/{deleted}/recover"),
    ):
        response = db_client.request(method, f"/staff/{path}", headers=bearer("dana"))
        assert response.status_code == 404, path
    add = db_client.post(
        f"/staff/groups/{group}/participants",
        json={"code": code_of("dana")},
        headers=bearer("dana"),
    )
    assert add.status_code == 404

    # The same data does count for a participant, so the comparison above means something.
    set_role("rita", "developer")
    set_role("dana", "participant")
    listed = db_client.get("/staff/participants", headers=bearer("rita")).json()
    assert listed["total"] == 2
