"""Writes that nobody waits for: records of what happened, made after the answer."""

import asyncio
from collections.abc import Awaitable, Callable

from app.core.logging import get_logger

log = get_logger(__name__)

MAX_WAITING = 500


class BackgroundWrites:
    """Runs small writes on the side. One that fails is only logged, and when the database does not
    keep up the new ones are dropped."""

    def __init__(self, what: str) -> None:
        self._what = what
        self._tasks: set[asyncio.Task[None]] = set()

    def add(self, write: Callable[[], Awaitable[object]], **about: str) -> None:
        if len(self._tasks) >= MAX_WAITING:
            log.warning(f"{self._what}_dropped", **about)
            return
        task = asyncio.create_task(self._run(write, about))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _run(self, write: Callable[[], Awaitable[object]], about: dict[str, str]) -> None:
        try:
            await write()
        except Exception as exc:
            log.warning(f"{self._what}_not_recorded", reason=type(exc).__name__, **about)

    async def drain(self) -> None:
        """Waits for the ones still being written."""
        if self._tasks:
            await asyncio.wait(set(self._tasks), timeout=5)
