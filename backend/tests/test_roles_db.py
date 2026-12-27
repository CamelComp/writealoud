"""Roles: what each one gets, reading them from the database every time, and how they are given."""

import re
import uuid
from functools import partial
from typing import Annotated, get_args

import asyncpg
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.access import CurrentAdmin, CurrentStaff, StaffMember, requires
from app.core.auth import get_verifier
from app.core.config import Settings
from app.domain.roles import PERMISSIONS, STAFF_ROLES, TEAM_MANAGERS, Permission, Role, views_of
from app.domain.team import TeamStore
from app.main import create_app
from scripts import set_role as script
from tests.db import DBClient, NamesAsTokens, bearer, rows, set_role, sql, user_id


def me(client: TestClient, token: str | None = None) -> dict[str, object]:
    response = client.get("/me", headers=bearer(token) if token else {})
    assert response.status_code == 200, response.text
    return response.json()  # type: ignore[no-any-return]


# --- the table ----------------------------------------------------------------------------


def test_the_permission_table() -> None:
    assert set(PERMISSIONS) == set(get_args(Role))
    assert STAFF_ROLES == ("researcher", "admin", "developer")
    assert TEAM_MANAGERS == ("admin", "developer")
    assert not PERMISSIONS["participant"]
    assert PERMISSIONS["developer"] == set(get_args(Permission))
    assert PERMISSIONS["developer"] - PERMISSIONS["admin"] == {"see_examples"}
    assert PERMISSIONS["admin"] - PERMISSIONS["researcher"] == {
        "view_costs",
        "manage_team",
        "view_access_log",
        "recover_documents",
    }


def test_each_role_may_look_through_those_below() -> None:
    assert views_of("developer") == views_of("admin") == ["researcher", "participant"]
    assert views_of("researcher") == ["participant"]
    assert views_of("participant") == []


# --- GET /me ------------------------------------------------------------------------------


def test_me_for_each_role(db_client: DBClient) -> None:
    set_role("rita", "researcher")
    set_role("alba", "admin")
    set_role("dana", "developer")
    assert me(db_client) == {
        "signed_in": False,
        "accounts": True,
        "role": None,
        "permissions": [],
        "views": [],
    }
    for name, role in (
        ("ana", "participant"),
        ("rita", "researcher"),
        ("alba", "admin"),
        ("dana", "developer"),
    ):
        answer = me(db_client, name)
        assert (answer["signed_in"], answer["role"]) == (True, role)
        assert answer["permissions"] == sorted(PERMISSIONS[role])  # type: ignore[index]
        assert answer["views"] == [
            {"role": below, "permissions": sorted(PERMISSIONS[below])}
            for below in views_of(role)  # type: ignore[arg-type]
        ]


def test_asking_who_i_am_creates_no_profile(db_client: DBClient) -> None:
    me(db_client, "ana")
    assert rows("select * from profiles") == []


def test_me_refuses_a_bad_token(db_client: DBClient) -> None:
    assert db_client.get("/me", headers=bearer("expired")).status_code == 401


def test_me_without_accounts_is_not_an_error(client: TestClient) -> None:
    assert me(client, "ignored") == {
        "signed_in": False,
        "accounts": False,
        "role": None,
        "permissions": ["choose_providers"],
        "views": [],
    }


def test_me_with_sign_in_but_no_database() -> None:
    app = create_app()
    app.dependency_overrides[get_verifier] = NamesAsTokens
    answer = me(TestClient(app), "ana")
    assert (answer["signed_in"], answer["accounts"], answer["role"]) == (True, False, None)


def test_me_with_the_database_down() -> None:
    settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        database_url="postgresql://nobody:x@127.0.0.1:1/none",  # type: ignore[arg-type]
    )
    app = create_app(settings)
    app.dependency_overrides[get_verifier] = NamesAsTokens
    with TestClient(app) as client:
        assert me(client)["accounts"] is True  # a guest needs no database
        assert client.get("/me", headers=bearer("ana")).status_code == 503


# --- the dependencies ---------------------------------------------------------------------


@pytest.fixture
def guarded(db_app: FastAPI) -> FastAPI:
    @db_app.get("/try/staff")
    async def staff(member: CurrentStaff) -> str:
        return member.role

    @db_app.get("/try/admin")
    async def admin(member: CurrentAdmin) -> str:
        return member.role

    @db_app.get("/try/export")
    async def export(member: Annotated[StaffMember, Depends(requires("export_data"))]) -> str:
        return member.role

    return db_app


def test_each_role_gets_the_right_answer(guarded: FastAPI) -> None:
    set_role("rita", "researcher")
    set_role("alba", "admin")
    expected = {
        None: (401, 401, 401),
        "expired": (401, 401, 401),
        "ana": (403, 403, 403),
        "rita": (200, 403, 200),
        "alba": (200, 200, 200),
    }
    with DBClient(guarded) as client:
        for token, codes in expected.items():
            headers = bearer(token) if token else {}
            got = tuple(
                client.get(f"/try/{path}", headers=headers).status_code
                for path in ("staff", "admin", "export")
            )
            assert got == codes, token


def test_a_role_taken_away_is_gone_on_the_next_request(guarded: FastAPI) -> None:
    set_role("alba", "admin")
    with DBClient(guarded) as client:
        assert client.get("/try/admin", headers=bearer("alba")).status_code == 200
        set_role("alba", "researcher")
        assert client.get("/try/admin", headers=bearer("alba")).status_code == 403
        assert client.get("/try/staff", headers=bearer("alba")).status_code == 200
        set_role("alba", "participant")
        assert client.get("/try/staff", headers=bearer("alba")).status_code == 403
        assert me(client, "alba")["permissions"] == []


# --- profiles -----------------------------------------------------------------------------


def test_participant_codes_are_random_unique_and_never_change(db_client: DBClient) -> None:
    sql("insert into profiles (id) select gen_random_uuid() from generate_series(1, 500)")
    codes = [r["participant_code"] for r in rows("select participant_code from profiles")]
    assert len(set(codes)) == 500
    assert all(re.fullmatch(r"P-[2-9A-HJKMNP-Z]{8}", code) for code in codes), codes[:3]
    with pytest.raises(asyncpg.RaiseError):
        sql("update profiles set participant_code = 'P-22222222'")
    with pytest.raises(asyncpg.CheckViolationError):
        sql("update profiles set role = 'owner'")


def test_a_role_and_a_first_document_share_the_profile(db_client: DBClient) -> None:
    # The role first, then a document...
    set_role("rita", "researcher")
    assert db_client.post("/documents", json={}, headers=bearer("rita")).status_code == 201
    assert me(db_client, "rita")["role"] == "researcher"
    # ...and the document first, then the role: the same row, with the same code.
    db_client.post("/documents", json={}, headers=bearer("ana"))
    query = "select participant_code from profiles where id = $1"
    [before] = rows(query, user_id("ana"))
    db_client.portal.call(  # type: ignore[union-attr]
        partial(TeamStore(db_client.app.state.database).set_role_by_hand, name=None),  # type: ignore[attr-defined]
        user_id("ana"),
        "admin",
    )
    assert me(db_client, "ana")["role"] == "admin"
    assert rows(query, user_id("ana")) == [before]
    assert rows("select count(*) as n from documents")[0]["n"] == 2


# --- scripts/set_role.py ------------------------------------------------------------------


def run_script(client: DBClient, person: uuid.UUID, role: Role) -> int:
    assert client.portal is not None
    database = client.app.state.database  # type: ignore[attr-defined]
    return client.portal.call(script.set_role, database, person, role, "localhost")


def test_the_script_asks_before_it_changes_anything(
    db_client: DBClient, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    ana = user_id("ana")
    monkeypatch.setattr("builtins.input", lambda _: "no")
    assert run_script(db_client, ana, "admin") == 1
    assert rows("select * from profiles") == []

    monkeypatch.setattr("builtins.input", lambda _: "yes")
    assert run_script(db_client, ana, "admin") == 0
    assert me(db_client, "ana")["role"] == "admin"
    shown = capsys.readouterr().out
    assert "no profile yet" in shown
    assert "New role: admin" in shown

    monkeypatch.setattr("builtins.input", lambda _: pytest.fail("nothing to confirm"))
    assert run_script(db_client, ana, "admin") == 0
