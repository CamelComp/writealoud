import asyncio
import contextlib
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.api import (
    dictation,
    documents,
    edit,
    events,
    export,
    groups,
    health,
    invites,
    me,
    providers,
    staff,
)
from app.core.config import Settings, get_settings
from app.core.db import Database, DatabaseUnavailable
from app.core.logging import configure_logging, get_logger
from app.domain.documents import DocumentStore
from app.domain.events import EventLog
from app.domain.prices import Prices
from app.domain.usage import UsageLog

PURGE_EVERY_S = 24 * 60 * 60

log = get_logger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Builds the app. `settings` defaults to the environment; tests pass their own."""
    settings = settings or get_settings()
    configure_logging(settings.log_level, settings.log_format)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        # No DATABASE_URL: nothing is saved (app.state.documents stays None).
        if not settings.database_enabled:
            yield
            return
        database = await Database.open(settings)
        app.state.database = database
        app.state.documents = DocumentStore(database)
        app.state.events = EventLog(database)
        app.state.usage = UsageLog(database, Prices.parse(settings.usage_prices))
        purge = asyncio.create_task(_purge_daily(app.state.documents))
        try:
            yield
        finally:
            purge.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await purge
            await app.state.events.drain()
            await app.state.usage.drain()
            app.state.events = None
            app.state.usage = None
            app.state.documents = None
            app.state.database = None
            await database.close()

    app = FastAPI(title=settings.app_name, version=__version__, lifespan=lifespan)
    app.state.documents = None
    app.state.database = None
    app.state.events = None
    app.state.usage = None
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_exception_handler(DatabaseUnavailable, _database_unavailable)
    app.include_router(health.router)
    app.include_router(providers.router)
    app.include_router(dictation.router)
    app.include_router(edit.router)
    app.include_router(documents.router)
    app.include_router(export.router)
    app.include_router(events.router)
    app.include_router(me.router)
    app.include_router(invites.router)
    app.include_router(groups.router)
    app.include_router(staff.router)

    log.info(
        "app_started",
        env=settings.app_env,
        cors_origins=settings.cors_origin_list,
        database=settings.database_enabled,
    )
    return app


async def _database_unavailable(_request: Request, exc: Exception) -> JSONResponse:
    log.warning("database_unavailable", reason=str(exc))
    return JSONResponse({"detail": "database_unavailable"}, status_code=503)


async def _purge_daily(store: DocumentStore) -> None:
    """Empties the trash at startup and once a day. A failure waits for the next turn."""
    while True:
        try:
            log.info("trash_purged", documents=await store.purge())
        except Exception as exc:
            log.warning("trash_purge_failed", reason=type(exc).__name__)
        await asyncio.sleep(PURGE_EVERY_S)


app = create_app()
