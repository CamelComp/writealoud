"""Fixtures for tests against a real Postgres.

Set TEST_DATABASE_URL to a database the tests may wipe (its `public` schema is dropped and
rebuilt from supabase/migrations/ once per run, and emptied before each test):

    TEST_DATABASE_URL=postgresql://writealoud:writealoud@localhost/writealoud_test uv run pytest

Without it these tests are skipped, unless REQUIRE_DB_TESTS=1 (CI), where they fail instead.
"""

import asyncio
import os
from collections.abc import Callable, Coroutine, Iterator
from functools import partial
from pathlib import Path
from typing import Any
from uuid import NAMESPACE_DNS, uuid5

import asyncpg
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.auth import InvalidToken, User, get_verifier
from app.core.config import Settings
from app.domain.documents import DocumentStore
from app.main import create_app
from app.services.asr.fake import FakeASRService
from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry, get_llm_registry
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.registry import LLMRegistry

MIGRATIONS = Path(__file__).resolve().parents[2] / "supabase" / "migrations"
TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
TABLES = (
    "study_groups",
    "group_stays",
    "group_code_misses",
    "service_usage",
    "access_log",
    "staff_invites",
    "events",
    "segments",
    "documents",
    "profiles",
)


def _run[T](coro: Coroutine[Any, Any, T]) -> T:
    return asyncio.run(coro)


async def _execute(sql: str, *args: Any) -> list[asyncpg.Record]:
    conn = await asyncpg.connect(TEST_DATABASE_URL)
    try:
        if args:
            return await conn.fetch(sql, *args)
        await conn.execute(sql)
        return []
    finally:
        await conn.close()


def sql(query: str, *args: Any) -> list[asyncpg.Record]:
    """Runs SQL on the test database, outside the app (to arrange or inspect data)."""
    return _run(_execute(query, *args))


async def _fetch(query: str, *args: Any) -> list[asyncpg.Record]:
    conn = await asyncpg.connect(TEST_DATABASE_URL)
    try:
        return await conn.fetch(query, *args)
    finally:
        await conn.close()


def rows(query: str, *args: Any) -> list[asyncpg.Record]:
    """Reads rows from the test database, outside the app (one statement, with or without
    arguments)."""
    return _run(_fetch(query, *args))


@pytest.fixture(scope="session")
def database_url() -> str:
    if not TEST_DATABASE_URL:
        if os.environ.get("REQUIRE_DB_TESTS") == "1":
            pytest.fail("REQUIRE_DB_TESTS=1 but TEST_DATABASE_URL is not set")
        pytest.skip("TEST_DATABASE_URL is not set")
    migrations = sorted(MIGRATIONS.glob("*.sql"))
    assert migrations, f"no migrations in {MIGRATIONS}"
    sql("drop schema if exists public cascade; create schema public;")
    for migration in migrations:
        sql(migration.read_text(encoding="utf-8"))
    return TEST_DATABASE_URL


@pytest.fixture
def db_settings(database_url: str) -> Settings:
    sql(f"truncate {', '.join(TABLES)} cascade")
    return Settings(
        _env_file=None,  # type: ignore[call-arg]
        database_url=database_url,  # type: ignore[arg-type]
        database_pool_max=4,
        log_format="console",
    )


class NamesAsTokens:
    """Stands in for Supabase: any name is a valid token for the person of that name."""

    async def verify(self, token: str) -> User:
        if token == "expired":
            raise InvalidToken
        return User(id=uuid5(NAMESPACE_DNS, token))


@pytest.fixture
def db_app(db_settings: Settings) -> FastAPI:
    app = create_app(db_settings)
    app.dependency_overrides[get_verifier] = NamesAsTokens
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(
        FakeASRService(("hello there",), ms_per_word=10)
    )
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(FakeLLMEditor())
    return app


class DBClient(TestClient):
    """A TestClient for an app with a database."""

    def store[T](self, method: Callable[..., Coroutine[Any, Any, T]], *args: Any) -> T:
        """Runs a DocumentStore method on the app's event loop (where its pool lives)."""
        assert self.portal is not None
        store: DocumentStore = self.app.state.documents  # type: ignore[attr-defined]
        return self.portal.call(partial(method, store, *args))


def user_id(name: str) -> Any:
    return uuid5(NAMESPACE_DNS, name)


def set_role(name: str, role: str) -> None:
    """Gives a person a role, with a profile if they have none, outside the app."""
    sql(
        "insert into profiles (id, role) values ($1, $2) "
        "on conflict (id) do update set role = excluded.role",
        user_id(name),
        role,
    )


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def db_client(db_app: FastAPI) -> Iterator[DBClient]:
    with DBClient(db_app) as client:
        yield client
