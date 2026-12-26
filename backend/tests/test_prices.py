from decimal import Decimal

import pytest

from app.domain.prices import Prices

TABLE = """{"an-llm": {"input": 1.5, "output": 6}, "an-asr": {"audio_hour": 0.36},
            "by-session": {"session_hour": 0.36}}"""


def cost(model: str, **use: int | None) -> Decimal | None:
    price = Prices.parse(TABLE).of(model)
    assert price
    known = {"input_tokens": None, "output_tokens": None, "audio_ms": None, "duration_ms": 0}
    return price.cost(**(known | use))  # type: ignore[arg-type]


def test_costs_worked_out_by_hand() -> None:
    # 2,000 x $1.5/M + 500 x $6/M = $0.003 + $0.003
    assert cost("an-llm", input_tokens=2000, output_tokens=500) == Decimal("0.006")
    # 100 s of $0.36 an hour = $0.01
    assert cost("an-asr", audio_ms=100_000, duration_ms=999_000) == Decimal("0.01")
    assert cost("by-session", audio_ms=1, duration_ms=100_000) == Decimal("0.01")


def test_what_is_not_known_has_no_cost() -> None:
    assert cost("an-llm", input_tokens=2000) is None
    assert cost("an-asr", duration_ms=100_000) is None
    assert Prices.parse(TABLE).of("another") is None
    assert Prices.parse(" ").of("an-llm") is None


@pytest.mark.parametrize(
    "text",
    [
        "{",
        "[]",
        '{"a": 1}',
        '{"a": {}}',
        '{"a": {"input": 1}}',
        '{"a": {"input": -1, "output": 1}}',
        '{"a": {"audio_hour": 1, "session_hour": 1}}',
        '{"a": {"per_token": 1}}',
    ],
)
def test_a_wrong_table_is_no_table(text: str) -> None:
    prices = Prices.parse(text)
    assert prices.invalid
    assert prices.of("a") is None
    assert not Prices.parse(TABLE).invalid
