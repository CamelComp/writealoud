"""What the paid services were used for: each text edit and each speech recognition session.

It measures and nothing else: no limit, nothing refused. Never text, never audio. The two wrappers
have the interfaces of the services they wrap, so whoever uses a service does not know it is being
measured, and a failure to record is only logged.

What a service does not tell is left unknown, never guessed: an edit that was cancelled or failed
may have been charged, but its tokens do not come back.
"""

import time
from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass
from datetime import datetime
from functools import partial
from uuid import UUID

from app.core.background import BackgroundWrites
from app.core.db import Database
from app.domain.prices import Prices
from app.domain.usage_types import Origin, Outcome, Total, UsageRow, UseOfDay
from app.repositories import usage as repo
from app.services.asr.base import SAMPLE_RATE, ASRService, TranscriptChunk
from app.services.llm.base import EditRequest, EditResult, LLMEditor

_BYTES_PER_MS = SAMPLE_RATE * 2 // 1000


@dataclass(frozen=True, slots=True)
class Costs:
    rows: Sequence[UseOfDay]
    month: Total
    """The calendar month of today, in the reader's time zone, whatever the period asked for."""
    prices_invalid: bool


class UsageLog:
    def __init__(self, database: Database, prices: Prices) -> None:
        self._db = database
        self._prices = prices
        self._writes = BackgroundWrites("usage")

    def record(self, user_id: UUID | None, row: UsageRow) -> None:
        price = self._prices.of(row.model)
        cost = price and price.cost(
            input_tokens=row.input_tokens,
            output_tokens=row.output_tokens,
            audio_ms=row.audio_ms,
            duration_ms=row.duration_ms,
        )
        text = price and price.model_dump_json(exclude_none=True)
        self._writes.add(partial(self._write, user_id, row, text, cost), service=row.service)

    async def _write(self, user_id: UUID | None, *args: object) -> None:
        async with self._db.connection() as conn, conn.transaction():
            await repo.insert(conn, user_id, *args)  # type: ignore[arg-type]

    async def drain(self) -> None:
        await self._writes.drain()

    async def costs(
        self, since: datetime, until: datetime, zone: str, *, examples: bool = False
    ) -> Costs:
        """Raises UnknownTimeZone."""
        async with self._db.connection() as conn:
            return Costs(
                rows=await repo.by_day(conn, since, until, zone, examples=examples),
                month=await repo.this_month(conn, zone, examples=examples),
                prices_invalid=self._prices.invalid,
            )


class Meter:
    """Measures the services one request uses. Without a log (no database) it gives them back as
    they are."""

    def __init__(self, usage: UsageLog | None, user_id: UUID | None, origin: Origin) -> None:
        self._usage = usage
        self._user_id = user_id
        self._origin = origin

    def llm(self, provider: str, editor: LLMEditor) -> LLMEditor:
        return MeteredEditor(self, provider, editor) if self._usage else editor

    def asr(self, provider: str, service: ASRService) -> ASRService:
        return MeteredASR(self, provider, service) if self._usage else service

    def record(
        self,
        service: str,
        provider: str,
        model: str,
        outcome: Outcome,
        began: float,
        *,
        audio_ms: int | None = None,
        input_tokens: int | None = None,
        output_tokens: int | None = None,
    ) -> None:
        assert self._usage is not None
        self._usage.record(
            self._user_id,
            UsageRow(
                service=service,
                provider=provider,
                model=model,
                origin=self._origin,
                outcome=outcome,
                duration_ms=round((time.monotonic() - began) * 1000),
                audio_ms=audio_ms,
                input_tokens=input_tokens,
                output_tokens=output_tokens,
            ),
        )


class MeteredEditor:
    def __init__(self, meter: Meter, provider: str, editor: LLMEditor) -> None:
        self._meter = meter
        self._provider = provider
        self._editor = editor
        self.model_name = editor.model_name

    async def edit(self, request: EditRequest) -> EditResult:
        began = time.monotonic()
        outcome: Outcome = "cancelled"  # what it is if nothing below says otherwise
        result: EditResult | None = None
        try:
            result = await self._editor.edit(request)
            outcome = "done"
            return result
        except Exception:
            outcome = "failed"
            raise
        finally:
            self._meter.record(
                "llm",
                self._provider,
                self.model_name,
                outcome,
                began,
                input_tokens=result and result.input_tokens,
                output_tokens=result and result.output_tokens,
            )


class MeteredASR:
    def __init__(self, meter: Meter, provider: str, service: ASRService) -> None:
        self._meter = meter
        self._provider = provider
        self._service = service
        self.model_name = service.model_name

    async def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        began = time.monotonic()
        outcome: Outcome = "cancelled"  # the recording was cancelled, or the client left
        sent = 0

        async def counted() -> AsyncIterator[bytes]:
            nonlocal sent
            async for chunk in audio:
                sent += len(chunk)
                yield chunk

        chunks = self._service.transcribe_stream(counted(), language=language)
        try:
            async for chunk in chunks:
                yield chunk
            outcome = "done"
        except Exception:
            outcome = "failed"
            raise
        finally:
            self._meter.record(
                "asr",
                self._provider,
                self.model_name,
                outcome,
                began,
                audio_ms=sent // _BYTES_PER_MS,
            )
