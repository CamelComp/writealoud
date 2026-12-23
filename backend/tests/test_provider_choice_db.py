"""Choosing the services by name: for the research team on a server with accounts, for anyone on
one without."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.auth import get_verifier
from app.core.config import Settings
from app.main import create_app
from tests.db import DBClient, NamesAsTokens, bearer, set_role
from tests.test_documents_disabled import START

EDIT = {"text": "so i think", "level": 1}


def first_message(client: TestClient, token: str | None, **choice: str) -> dict[str, object]:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "token": token, **choice})
        return ws.receive_json()  # type: ignore[no-any-return]


def edit(client: TestClient, token: str | None, llm: str | None) -> int:
    headers = bearer(token) if token else {}
    return client.post("/edit", json={**EDIT, "llm": llm}, headers=headers).status_code


@pytest.mark.parametrize("token", [None, "ana"])
def test_others_get_the_default_and_cannot_choose(db_client: DBClient, token: str | None) -> None:
    assert first_message(db_client, token)["type"] == "ready"
    assert edit(db_client, token, None) == 200
    # Even the default service, asked for by name.
    for choice in ({"asr": "fake"}, {"llm": "fake"}):
        message = first_message(db_client, token, **choice)
        assert (message["type"], message["code"]) == ("error", "bad_message")
    assert edit(db_client, token, "fake") == 403


@pytest.mark.parametrize("role", ["researcher", "admin"])
def test_the_team_chooses_until_the_role_is_gone(db_client: DBClient, role: str) -> None:
    set_role("rita", role)
    assert first_message(db_client, "rita", asr="fake", llm="fake")["type"] == "ready"
    assert edit(db_client, "rita", "fake") == 200
    assert edit(db_client, "rita", "nope") == 400
    set_role("rita", "participant")
    assert first_message(db_client, "rita", asr="fake")["code"] == "bad_message"
    assert edit(db_client, "rita", "fake") == 403


def test_without_accounts_anyone_chooses(client: TestClient) -> None:
    assert first_message(client, None, asr="fake", llm="fake")["type"] == "ready"
    assert edit(client, None, "fake") == 200


def test_with_the_database_down_only_a_choice_is_refused() -> None:
    settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        database_url="postgresql://nobody:x@127.0.0.1:1/none",  # type: ignore[arg-type]
    )
    app: FastAPI = create_app(settings)
    app.dependency_overrides[get_verifier] = NamesAsTokens
    with TestClient(app) as client:
        assert first_message(client, "rita")["type"] == "ready"
        assert edit(client, "rita", None) == 200
        assert first_message(client, "rita", asr="fake")["code"] == "internal"
        assert edit(client, "rita", "fake") == 503
