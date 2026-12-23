"""The price table, from USAGE_PRICES. Prices are never written in the code: they change, and the
repository is public. Without a table, use is recorded and has no cost.

    USAGE_PRICES={"some-llm": {"input": 1, "output": 2}, "some-asr": {"audio_hour": 0.5}}

In US dollars: `input` and `output` for a million tokens, `audio_hour` for an hour of audio sent,
`session_hour` for an hour of open connection (services that charge for the time connected).
"""

from collections.abc import Mapping
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError, model_validator

from app.core.logging import get_logger

log = get_logger(__name__)

Amount = Annotated[Decimal, Field(ge=0, le=100_000)]

_PER_TOKENS = 1_000_000
_HOUR_MS = 3_600_000


class Price(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    input: Amount | None = None
    output: Amount | None = None
    audio_hour: Amount | None = None
    session_hour: Amount | None = None

    @model_validator(mode="after")
    def _is_for_one_service(self) -> "Price":
        given = frozenset(self.model_dump(exclude_none=True))
        if given not in ({"input", "output"}, {"audio_hour"}, {"session_hour"}):
            raise ValueError("needs input and output, or audio_hour, or session_hour")
        return self

    def cost(
        self,
        *,
        input_tokens: int | None,
        output_tokens: int | None,
        audio_ms: int | None,
        duration_ms: int,
    ) -> Decimal | None:
        """None when what it charges for is not known."""
        if self.input is not None and self.output is not None:
            if input_tokens is None or output_tokens is None:
                return None
            return (input_tokens * self.input + output_tokens * self.output) / _PER_TOKENS
        if self.audio_hour is not None:
            return None if audio_ms is None else audio_ms * self.audio_hour / _HOUR_MS
        assert self.session_hour is not None
        # Only a recognition session has audio; an edit is not open by the hour.
        return None if audio_ms is None else duration_ms * self.session_hour / _HOUR_MS


_TABLE = TypeAdapter(dict[str, Price])


class Prices:
    def __init__(self, table: Mapping[str, Price], *, invalid: bool = False) -> None:
        self._table = table
        self.invalid = invalid
        """The table is there but cannot be read: everything goes without a price."""

    @classmethod
    def parse(cls, text: str) -> "Prices":
        """A wrong table is a loud warning, not a server that does not start."""
        if not text.strip():
            return cls({})
        try:
            return cls(_TABLE.validate_json(text))
        except ValidationError as exc:
            log.error("usage_prices_invalid", errors=exc.error_count())
            return cls({}, invalid=True)

    def of(self, model: str) -> Price | None:
        return self._table.get(model)
