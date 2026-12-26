"""Access control over every route of the app, HTTP and WebSocket, hidden ones included.

Each route is either in one of the two lists below or a staff route, under /staff. A new route
that is in neither fails here until someone decides who may call it. Staff routes are then called
for real: 401 without an account, 403 for a participant, 404 on a server without accounts.
"""

import re
from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.routing import iter_route_contexts
from fastapi.testclient import TestClient

from app.api.access import CurrentAdmin, CurrentStaff
from tests.db import DBClient, bearer

STAFF = "/staff"

# Anyone, with or without an account. None of them returns saved data.
OPEN = {
    ("GET", "/openapi.json"),
    ("GET", "/docs"),
    ("GET", "/docs/oauth2-redirect"),
    ("GET", "/redoc"),
    ("GET", "/health"),
    ("GET", "/asr/providers"),
    ("GET", "/llm/providers"),
    ("GET", "/me"),
    ("POST", "/edit"),
    ("POST", "/export/docx"),
    ("WS", "/ws/dictation"),
}
# People with an account, each on their own data.
SIGNED_IN = {
    ("GET", "/documents"),
    ("POST", "/documents"),
    ("GET", "/documents/{document_id}"),
    ("PATCH", "/documents/{document_id}"),
    ("DELETE", "/documents/{document_id}"),
    ("PUT", "/documents/{document_id}/content"),
    ("POST", "/events"),
    ("POST", "/invites/check"),
    ("POST", "/invites/accept"),
    ("GET", "/groups/mine"),
    ("POST", "/groups/check"),
    ("POST", "/groups/join"),
}


def routes_of(app: FastAPI) -> Iterator[tuple[str, str]]:
    for route in iter_route_contexts(app.routes):
        methods = getattr(route, "methods", None)
        for method in sorted((methods or {"WS"}) - {"HEAD"}):
            yield method, str(route.path)


def is_staff(path: str) -> bool:
    return path == STAFF or path.startswith(f"{STAFF}/")


def staff_routes(app: FastAPI) -> list[tuple[str, str]]:
    return [(m, p) for m, p in routes_of(app) if is_staff(p)]


def call(client: TestClient, method: str, path: str, token: str | None = None) -> int:
    url = re.sub(r"\{[^}]+\}", str(uuid4()), path)
    headers = bearer(token) if token else {}
    return client.request(method, url, headers=headers).status_code


def assert_staff_only(client: TestClient, app: FastAPI) -> None:
    for method, path in staff_routes(app):
        assert method != "WS", f"{path}: this test only knows how to call HTTP routes"
        assert call(client, method, path) == 401, f"{method} {path} without an account"
        assert call(client, method, path, "ana") == 403, f"{method} {path} as a participant"


def test_every_route_is_accounted_for(db_app: FastAPI) -> None:
    found = set(routes_of(db_app))
    unknown = {(m, p) for m, p in found if not is_staff(p)} - OPEN - SIGNED_IN
    assert not unknown, f"decide who may call {unknown}, then list it here or move it to {STAFF}"
    assert found >= OPEN | SIGNED_IN, "routes listed here no longer exist"


def test_signed_in_routes_need_an_account(db_client: DBClient) -> None:
    for method, path in SIGNED_IN:
        assert call(db_client, method, path) == 401, f"{method} {path}"


def test_staff_routes_are_for_the_team_only(db_client: DBClient, db_app: FastAPI) -> None:
    assert_staff_only(db_client, db_app)


def test_staff_routes_do_not_exist_without_accounts(client: TestClient) -> None:
    app = client.app
    assert isinstance(app, FastAPI)
    for method, path in staff_routes(app):
        assert call(client, method, path, "ana") == 404, f"{method} {path}"


def test_an_unprotected_staff_route_is_caught(db_app: FastAPI) -> None:
    router = APIRouter(prefix=STAFF)

    @router.get("/safe/{thing_id}")
    async def safe(member: CurrentStaff) -> str:
        return member.role

    @router.get("/safe-admin", include_in_schema=False)
    async def safe_admin(member: CurrentAdmin) -> str:
        return member.role

    db_app.include_router(router)
    with DBClient(db_app) as client:
        assert_staff_only(client, db_app)

        @db_app.get("/staff/forgotten", include_in_schema=False)
        async def forgotten() -> str:
            return "participants' data"

        with pytest.raises(AssertionError, match="/staff/forgotten"):
            assert_staff_only(client, db_app)
