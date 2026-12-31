"""The research team: invitations, roles, the last administrator, and the access log."""

import asyncio
from functools import partial
from typing import Any

import asyncpg
import pytest

from app.api.staff.access_log import PAGE
from app.domain.team import LastAdministrator, TeamStore
from tests.db import DBClient, bearer, rows, set_role, sql, user_id


@pytest.fixture
def client(db_client: DBClient) -> DBClient:
    """With one administrator, Alba."""
    set_role("alba", "admin")
    sql("update profiles set staff_name = 'Project lead'")
    return db_client


def ask(client: DBClient, who: str, method: str, path: str, body: Any = None) -> Any:
    return client.request(method, path, json=body, headers=bearer(who))


def invite(client: DBClient, role: str = "researcher", name: str = "Assistant 1") -> dict[str, Any]:
    response = ask(client, "alba", "POST", "/staff/team/invites", {"role": role, "name": name})
    assert response.status_code == 201, response.text
    return response.json()  # type: ignore[no-any-return]


def accept(client: DBClient, who: str, secret: str) -> tuple[int, str]:
    response = ask(client, who, "POST", "/invites/accept", {"secret": secret})
    return response.status_code, response.json().get("detail") or response.json()["role"]


def check(client: DBClient, who: str, secret: str) -> tuple[int, str]:
    response = ask(client, who, "POST", "/invites/check", {"secret": secret})
    return response.status_code, response.json().get("detail") or response.json()["role"]


def role(client: DBClient, who: str) -> str:
    return ask(client, who, "GET", "/me").json()["role"]  # type: ignore[no-any-return]


def team(client: DBClient) -> dict[str, Any]:
    response = ask(client, "alba", "GET", "/staff/team")
    assert response.headers["cache-control"] == "no-store"
    return response.json()  # type: ignore[no-any-return]


def logged() -> list[tuple[str, str | None, str | None]]:
    found = rows("select action, actor_name, subject_name from access_log order by id")
    return [(r["action"], r["actor_name"], r["subject_name"]) for r in found]


# --- invitations --------------------------------------------------------------------------


def test_an_invitation_makes_a_member(client: DBClient) -> None:
    made = invite(client)
    assert made["secret"] not in str(rows("select * from staff_invites"))  # only its hash
    assert [i["name"] for i in team(client)["invites"]] == ["Assistant 1"]
    assert "secret" not in team(client)["invites"][0]

    assert check(client, "rita", made["secret"]) == (200, "researcher")
    assert rows("select * from profiles where id = $1", user_id("rita")) == []  # looking is free
    assert role(client, "rita") == "participant"
    assert accept(client, "rita", made["secret"]) == (200, "researcher")
    assert role(client, "rita") == "researcher"

    now = team(client)
    assert now["invites"] == []
    assert [(m["name"], m["role"], m["you"]) for m in now["members"]] == [
        ("Project lead", "admin", True),
        ("Assistant 1", "researcher", False),
    ]
    assert logged() == [
        ("invite_created", "Project lead", "Assistant 1"),
        ("invite_accepted", "Assistant 1", "Assistant 1"),
    ]


def test_the_team_shows_when_each_one_last_signed_in(client: DBClient) -> None:
    assert team(client)["members"][0]["last_sign_in"] is None  # the accounts are not here
    sql("create schema auth; create table auth.users (id uuid, last_sign_in_at timestamptz)")
    try:
        sql("insert into auth.users values ($1, '2026-12-20T15:00:00Z')", user_id("alba"))
        assert team(client)["members"][0]["last_sign_in"] == "2026-12-20T15:00:00Z"
    finally:
        sql("drop schema auth cascade")


def test_the_invitation_says_whether_the_person_has_texts(client: DBClient) -> None:
    secret = invite(client)["secret"]

    def has_documents(who: str) -> bool:
        body = ask(client, who, "POST", "/invites/check", {"secret": secret}).json()
        return body["has_documents"]  # type: ignore[no-any-return]

    set_role("bia", "participant")
    sql("insert into documents (user_id) values ($1)", user_id("bia"))
    assert has_documents("bia") is True
    assert has_documents("rita") is False  # someone else's text is not hers


def test_a_used_link_is_refused_except_to_whoever_just_used_it(client: DBClient) -> None:
    secret = invite(client)["secret"]
    assert accept(client, "rita", secret)[0] == 200
    assert accept(client, "rita", secret) == (200, "researcher")  # a double click
    assert accept(client, "bia", secret) == (409, "invite_used")
    assert check(client, "bia", secret) == (409, "invite_used")
    assert len(logged()) == 2
    # Nor does it let Rita back in after she is removed.
    ask(client, "alba", "DELETE", f"/staff/team/{user_id('rita')}")
    assert accept(client, "rita", secret) == (409, "invite_used")


def test_expired_cancelled_and_unknown_links_are_refused(client: DBClient) -> None:
    expired, cancelled = invite(client), invite(client)
    sql("update staff_invites set expires_at = now() where id = $1::text::uuid", expired["id"])
    path = f"/staff/team/invites/{cancelled['id']}"
    assert ask(client, "alba", "DELETE", path).status_code == 204
    assert ask(client, "alba", "DELETE", path).status_code == 204  # cancelling twice is fine
    for who in (accept, check):
        assert who(client, "rita", expired["secret"]) == (409, "invite_expired")
        assert who(client, "rita", cancelled["secret"]) == (409, "invite_cancelled")
        assert who(client, "rita", "made-up") == (404, "invite_unknown")
    assert role(client, "rita") == "participant"
    assert [i["expired"] for i in team(client)["invites"]] == [True]
    assert [a for a, *_ in logged()].count("invite_cancelled") == 1


def test_a_member_does_not_use_an_invitation(client: DBClient) -> None:
    # An administrator who accepts a researcher's link would demote themselves.
    secret = invite(client)["secret"]
    assert check(client, "alba", secret) == (409, "already_on_team")
    assert accept(client, "alba", secret) == (409, "already_on_team")
    assert accept(client, "rita", secret)[0] == 200  # still good for someone else


def test_two_people_with_the_same_link(client: DBClient) -> None:
    secret = invite(client)["secret"]
    store = TeamStore(client.app.state.database)  # type: ignore[attr-defined]

    async def both() -> list[Any]:
        return await asyncio.gather(
            store.accept_invite(user_id("rita"), secret),
            store.accept_invite(user_id("bia"), secret),
            return_exceptions=True,
        )

    assert client.portal is not None
    results = client.portal.call(both)
    assert sorted(type(r).__name__ for r in results) == ["InviteRefused", "str"]


def test_invitations_are_validated(client: DBClient) -> None:
    for body in (
        {"role": "participant", "name": "x"},
        {"role": "researcher", "name": "   "},
        {"role": "researcher", "name": "x" * 81},
        {"role": "researcher", "name": "x", "days": 0},
        {"role": "researcher", "name": "x", "days": 31},
    ):
        response = ask(client, "alba", "POST", "/staff/team/invites", body)
        assert response.status_code == 422, body
    invite(client)
    [row] = rows("select expires_at - created_at as ttl from staff_invites")
    assert row["ttl"].days == 7


# --- roles --------------------------------------------------------------------------------


def test_changing_and_removing_a_member(client: DBClient) -> None:
    accept(client, "rita", invite(client)["secret"])
    client.post("/documents", json={"title": "Mine"}, headers=bearer("rita"))
    path = f"/staff/team/{user_id('rita')}"

    assert ask(client, "alba", "PATCH", path, {"role": "admin"}).status_code == 204
    assert role(client, "rita") == "admin"
    assert ask(client, "alba", "DELETE", path).status_code == 204
    assert role(client, "rita") == "participant"
    assert ask(client, "rita", "GET", "/staff/team").status_code == 403
    assert [d["title"] for d in ask(client, "rita", "GET", "/documents").json()] == ["Mine"]
    assert ask(client, "alba", "DELETE", path).status_code == 404  # no longer a member

    changes = rows("select details::text as d from access_log where action = 'role_changed'")
    assert [r["d"] for r in changes] == [
        '{"to": "admin", "from": "researcher"}',
        '{"to": "participant", "from": "admin"}',
    ]


def test_a_participant_is_not_a_member_to_change(client: DBClient) -> None:
    client.post("/documents", json={}, headers=bearer("ana"))
    response = ask(client, "alba", "PATCH", f"/staff/team/{user_id('ana')}", {"role": "admin"})
    assert response.status_code == 404
    assert role(client, "ana") == "participant"


def test_the_last_administrator_stays(client: DBClient) -> None:
    accept(client, "rita", invite(client)["secret"])
    path = f"/staff/team/{user_id('alba')}"
    for response in (
        ask(client, "alba", "DELETE", path),
        ask(client, "alba", "PATCH", path, {"role": "researcher"}),
    ):
        assert (response.status_code, response.json()) == (409, {"detail": "last_admin"})
    assert role(client, "alba") == "admin"

    ask(client, "alba", "PATCH", f"/staff/team/{user_id('rita')}", {"role": "admin"})
    assert ask(client, "alba", "DELETE", path).status_code == 204  # now there is another


@pytest.mark.parametrize("attempt", range(5))
def test_two_administrators_cannot_both_go_at_once(client: DBClient, attempt: int) -> None:
    set_role("rita", "admin")
    alba, rita = user_id("alba"), user_id("rita")
    store = TeamStore(client.app.state.database)  # type: ignore[attr-defined]
    # By themselves, and then each by the other.
    pairs = ((alba, alba), (rita, rita)) if attempt % 2 else ((alba, rita), (rita, alba))

    async def both() -> list[Any]:
        return await asyncio.gather(
            *(store.change_role(actor, member, "participant") for actor, member in pairs),
            return_exceptions=True,
        )

    assert client.portal is not None
    results = client.portal.call(both)
    assert sum(r is None for r in results) == 1, results
    assert rows("select count(*) as n from profiles where role = 'admin'")[0]["n"] == 1


def test_an_administrator_who_leaves_takes_their_invitations(client: DBClient) -> None:
    set_role("rita", "admin")
    secret = invite(client)["secret"]
    assert ask(client, "rita", "DELETE", f"/staff/team/{user_id('alba')}").status_code == 204
    assert accept(client, "alba", secret) == (409, "invite_cancelled")


def test_the_script_cannot_remove_the_last_administrator(client: DBClient) -> None:
    store = TeamStore(client.app.state.database)  # type: ignore[attr-defined]

    async def by_hand(name: str, role: Any) -> None:
        await store.set_role_by_hand(user_id(name), role, name=None)

    assert client.portal is not None
    with pytest.raises(LastAdministrator):
        client.portal.call(by_hand, "alba", "participant")
    client.portal.call(by_hand, "rita", "researcher")
    [entry] = ask(client, "alba", "GET", "/staff/access-log").json()["entries"]
    assert (entry["action"], entry["by_hand"], entry["actor_name"]) == ("role_changed", True, None)


# --- developers ---------------------------------------------------------------------------


def by_hand(client: DBClient, who: str, role: Any) -> None:
    store = TeamStore(client.app.state.database)  # type: ignore[attr-defined]
    assert client.portal is not None
    client.portal.call(partial(store.set_role_by_hand, user_id(who), role, name=None))


def test_the_only_administrator_can_become_a_developer(client: DBClient) -> None:
    secret = invite(client)["secret"]
    by_hand(client, "alba", "developer")
    assert role(client, "alba") == "developer"
    assert [(m["name"], m["role"], m["you"]) for m in team(client)["members"]] == [
        ("Project lead", "developer", True)
    ]
    assert accept(client, "rita", secret) == (200, "researcher")  # they still manage the team
    with pytest.raises(LastAdministrator):
        by_hand(client, "alba", "participant")
    # With a developer there, the last administrator may go.
    set_role("rita", "admin")
    assert ask(client, "rita", "DELETE", f"/staff/team/{user_id('rita')}").status_code == 204


def test_administrators_and_developers_invite_developers(client: DBClient) -> None:
    assert accept(client, "dana", invite(client, "developer")["secret"]) == (200, "developer")
    body = {"role": "developer", "name": "Another"}
    made = ask(client, "dana", "POST", "/staff/team/invites", body)
    assert made.status_code == 201
    secret = made.json()["secret"]
    assert check(client, "rita", secret) == (200, "developer")
    assert accept(client, "rita", secret) == (200, "developer")
    set_role("bia", "researcher")
    assert ask(client, "bia", "POST", "/staff/team/invites", body).status_code == 403


def test_a_developer_is_only_removed_by_a_developer(client: DBClient) -> None:
    set_role("dana", "developer")
    accept(client, "rita", invite(client)["secret"])
    path = f"/staff/team/{user_id('rita')}"
    assert ask(client, "alba", "PATCH", path, {"role": "developer"}).status_code == 422

    path = f"/staff/team/{user_id('dana')}"
    for response in (
        ask(client, "alba", "PATCH", path, {"role": "admin"}),
        ask(client, "dana", "PATCH", path, {"role": "admin"}),
        ask(client, "alba", "DELETE", path),
    ):
        assert (response.status_code, response.json()) == (409, {"detail": "role_set_by_hand"})
    assert role(client, "dana") == "developer"
    set_role("bia", "developer")
    assert ask(client, "bia", "DELETE", path).status_code == 204
    assert role(client, "dana") == "participant"


def test_the_last_one_who_manages_the_team_stays_even_a_developer(client: DBClient) -> None:
    by_hand(client, "alba", "developer")
    response = ask(client, "alba", "DELETE", f"/staff/team/{user_id('alba')}")
    assert (response.status_code, response.json()) == (409, {"detail": "last_admin"})


# --- the access log -----------------------------------------------------------------------


def test_only_administrators_manage_the_team_and_read_the_log(client: DBClient) -> None:
    set_role("rita", "researcher")
    for path in ("/staff/team", "/staff/access-log"):
        assert ask(client, "rita", "GET", path).status_code == 403
    body = {"role": "admin", "name": "Me"}
    assert ask(client, "rita", "POST", "/staff/team/invites", body).status_code == 403
    assert rows("select * from staff_invites") == []


def test_the_log_is_read_in_pages_newest_first(client: DBClient) -> None:
    sql(
        "insert into access_log (action, subject_name) "
        "select 'role_changed', n::text from generate_series(1, $1::int) n",
        PAGE + 1,
    )
    invite(client)
    first = ask(client, "alba", "GET", "/staff/access-log").json()
    assert len(first["entries"]) == PAGE
    assert first["entries"][0]["action"] == "invite_created"
    path = f"/staff/access-log?before={first['next_before']}"
    second = ask(client, "alba", "GET", path).json()
    assert [e["subject_name"] for e in second["entries"]] == ["2", "1"]
    assert second["next_before"] is None
    only = ask(client, "alba", "GET", "/staff/access-log?action=invite_created").json()
    assert len(only["entries"]) == 1


def test_the_log_is_append_only(client: DBClient) -> None:
    invite(client)
    for change in ("delete from access_log", "update access_log set action = 'x'"):
        with pytest.raises(asyncpg.RaiseError, match="append-only"):
            sql(change)
    # Erasing the person who did it does not touch the entry.
    set_role("rita", "admin")
    sql("delete from profiles where id = $1", user_id("alba"))
    assert logged() == [("invite_created", "Project lead", "Assistant 1")]
