"""Sign-in tokens: signed here with a throwaway key, checked as Supabase's would be."""

import asyncio
import json
import time
from collections.abc import Iterator
from typing import Any
from uuid import UUID, uuid4

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core import auth
from app.core.auth import AuthUnavailable, InvalidToken, SupabaseTokenVerifier, get_verifier
from app.main import create_app
from app.services.asr.fake import FakeASRService
from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry, get_llm_registry
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.registry import LLMRegistry

URL = "https://project.supabase.test"
USER_ID = uuid4()
KEY = ec.generate_private_key(ec.SECP256R1())
OTHER_KEY = ec.generate_private_key(ec.SECP256R1())
EDIT = {"text": "so I think we should meet", "level": 1}


def token(key: Any = KEY, alg: str = "ES256", kid: str = "k1", **claims: Any) -> str:
    payload = {
        "sub": str(USER_ID),
        "aud": "authenticated",
        "iss": f"{URL}/auth/v1",
        "exp": int(time.time()) + 3600,
        **claims,
    }
    payload = {k: v for k, v in payload.items() if v is not None}
    return jwt.encode(payload, key, algorithm=alg, headers={"kid": kid})


@pytest.fixture
def fetches(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """Serves the public key instead of the network, and records each fetch."""
    calls: list[str] = []
    jwk = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(KEY.public_key()))
    keys = {"keys": [{**jwk, "kid": "k1", "alg": "ES256", "use": "sig"}]}

    def fetch(client: jwt.PyJWKClient) -> Any:
        calls.append(client.uri)
        if client.jwk_set_cache is not None:
            client.jwk_set_cache.put(keys)
        return keys

    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", fetch)
    return calls


@pytest.fixture
def app(fetches: list[str]) -> Iterator[FastAPI]:
    app = create_app()
    verifier = SupabaseTokenVerifier(URL + "/")
    app.dependency_overrides[get_verifier] = lambda: verifier
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(FakeASRService())
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(FakeLLMEditor())
    yield app


async def _verify(value: str) -> UUID:
    return (await SupabaseTokenVerifier(URL).verify(value)).id


def verify(value: str) -> UUID:
    return asyncio.run(_verify(value))


def test_a_valid_token_gives_the_user(fetches: list[str]) -> None:
    assert verify(token()) == USER_ID
    assert fetches == [f"{URL}/auth/v1/.well-known/jwks.json"]


@pytest.mark.parametrize(
    "bad",
    [
        "",
        "not-a-token",
        token(exp=int(time.time()) - 60),
        token(exp=None),
        token(aud="anon"),
        token(iss="https://other.supabase.test/auth/v1"),
        token(sub="not-a-uuid"),
        token(sub=None),
        token(key=OTHER_KEY),
        token(kid="unknown"),
        token(key="a-shared-secret-of-at-least-32-bytes!", alg="HS256"),
        token(key=None, alg="none"),
    ],
    ids=[
        "empty",
        "junk",
        "expired",
        "no-expiry",
        "wrong-audience",
        "other-project",
        "bad-subject",
        "no-subject",
        "wrong-key",
        "unknown-key",
        "shared-secret",
        "unsigned",
    ],
)
def test_other_tokens_are_refused(fetches: list[str], bad: str) -> None:
    with pytest.raises(InvalidToken):
        verify(bad)


def test_unreachable_keys_are_not_an_invalid_token(monkeypatch: pytest.MonkeyPatch) -> None:
    def fetch(_: jwt.PyJWKClient) -> Any:
        raise jwt.PyJWKClientConnectionError("down")

    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", fetch)
    with pytest.raises(AuthUnavailable):
        verify(token())


def test_edit_accepts_guests_and_signed_in_users(app: FastAPI) -> None:
    client = TestClient(app)
    assert client.post("/edit", json=EDIT).status_code == 200
    signed_in = {"Authorization": f"Bearer {token()}"}
    assert client.post("/edit", json=EDIT, headers=signed_in).status_code == 200


def test_edit_refuses_a_bad_token(app: FastAPI) -> None:
    response = TestClient(app).post("/edit", json=EDIT, headers={"Authorization": "Bearer nope"})
    assert response.status_code == 401
    assert response.json() == {"detail": "unauthorized"}


def test_edit_says_when_tokens_cannot_be_checked(
    app: FastAPI, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def down(*_: Any) -> None:
        raise AuthUnavailable

    monkeypatch.setattr(auth, "user_for_token", down)
    response = TestClient(app).post("/edit", json=EDIT, headers={"Authorization": "Bearer x"})
    assert response.status_code == 503
    assert response.json() == {"detail": "auth_unavailable"}


def _first_message(app: FastAPI, value: str | None) -> dict[str, Any]:
    start = {
        "type": "start",
        "protocol": 1,
        "token": value,
        "language": "en",
        "level": 1,
        "audio": {"encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1},
    }
    with TestClient(app).websocket_connect("/ws/dictation") as ws:
        ws.send_json(start)
        return ws.receive_json()


def test_dictation_accepts_guests_and_signed_in_users(app: FastAPI) -> None:
    assert _first_message(app, None)["type"] == "ready"
    assert _first_message(app, token())["type"] == "ready"


def test_dictation_refuses_a_bad_token(app: FastAPI) -> None:
    message = _first_message(app, "nope")
    assert (message["type"], message["code"], message["fatal"]) == ("error", "unauthorized", True)


def test_without_supabase_tokens_are_ignored(app: FastAPI) -> None:
    app.dependency_overrides[get_verifier] = lambda: None
    response = TestClient(app).post("/edit", json=EDIT, headers={"Authorization": "Bearer nope"})
    assert response.status_code == 200
