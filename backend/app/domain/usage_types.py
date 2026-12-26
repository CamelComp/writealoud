"""Types of the use of the services."""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Literal

Origin = Literal["dictation", "level"]
Outcome = Literal["done", "cancelled", "failed"]


@dataclass(frozen=True, slots=True)
class UsageRow:
    """An edit, or a speech recognition session."""

    service: str
    provider: str
    model: str
    origin: Origin
    outcome: Outcome
    duration_ms: int
    audio_ms: int | None
    input_tokens: int | None
    output_tokens: int | None


@dataclass(frozen=True, slots=True)
class Total:
    uses: int
    cost_usd: Decimal
    """Of the uses that have one."""
    unpriced: int
    """Uses without a cost because their model had no price."""
    unmeasured: int
    """Uses without a cost because the service did not say what it counted, most of them
    cancelled or failed."""


@dataclass(frozen=True, slots=True)
class UseOfDay(Total):
    day: date
    service: str
    provider: str
    model: str
    origin: str
    guests: int
    cancelled: int
    failed: int
    audio_ms: int
    input_tokens: int
    output_tokens: int
