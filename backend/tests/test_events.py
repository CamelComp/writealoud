"""The usage-event catalog: no payload can carry text, and docs/usage-events.md lists it all."""

import re
import types
import typing
from pathlib import Path
from typing import Any

import pytest

from app.domain.events import CATALOG, InvalidEvent, check, payload_fields

ROOT = Path(__file__).resolve().parents[2]
DOC = ROOT / "docs" / "usage-events.md"
BROWSER = ROOT / "frontend" / "src" / "features" / "events" / "track.ts"


def is_closed(annotation: Any) -> bool:
    """Only numbers, true or false, and values from a fixed list."""
    origin = typing.get_origin(annotation)
    if origin is typing.Literal:
        return True
    if origin is typing.Annotated:
        return is_closed(typing.get_args(annotation)[0])
    if origin in (typing.Union, types.UnionType):
        return all(is_closed(a) for a in typing.get_args(annotation))
    return annotation in (int, float, bool, type(None))


@pytest.mark.parametrize("type_", sorted(CATALOG))
def test_no_field_can_carry_text(type_: str) -> None:
    payload = CATALOG[type_].payload
    assert payload.model_config["extra"] == "forbid"
    for name, info in payload.model_fields.items():
        assert is_closed(info.annotation), f"{type_}.{name} could carry text"


def test_the_check_above_catches_text() -> None:
    for open_type in (str, str | None, list[str], dict[str, Any], Any):
        assert not is_closed(open_type)


def test_the_document_and_the_browser_list_the_same_events() -> None:
    text = DOC.read_text(encoding="utf-8")
    listed = dict(re.findall(r"^\| `(\w+)` \| (server|browser) \|", text, flags=re.MULTILINE))
    assert listed == {type_: spec.source for type_, spec in CATALOG.items()}
    for field in payload_fields():
        assert f"| `{field}` |" in text, f"{field} is not described"
    rows = dict(re.findall(r"^\| `(\w+)` \| (?:server|browser) \| (.*?) \|", text, re.MULTILINE))
    for type_, spec in CATALOG.items():
        assert set(re.findall(r"`(\w+)`", rows[type_])) == set(spec.payload.model_fields), type_

    interface = BROWSER.read_text(encoding="utf-8").split("interface Events {")[1].split("\n}")[0]
    sent = set(re.findall(r"^  (\w+):", interface, flags=re.MULTILINE))
    assert sent == {type_ for type_, spec in CATALOG.items() if spec.source == "browser"}


@pytest.mark.parametrize(
    ("type_", "payload"),
    [
        ("made_up", {}),
        ("document_created", {}),  # the server's own
        ("level_viewed", {"level": 2, "text": "my words"}),
        ("level_viewed", {"level": "2"}),
        ("level_viewed", {"level": 4}),
        ("level_viewed", {}),
        ("text_downloaded", {"level": 1, "format": "my words"}),
        ("clear", {"note": "my words"}),
        ("my words", {}),
    ],
)
def test_anything_else_is_refused_without_repeating_it(type_: str, payload: dict[str, Any]) -> None:
    with pytest.raises(InvalidEvent) as refused:
        check(type_, payload, source="browser")
    assert "my words" not in str(refused.value)


def test_a_browser_event_passes() -> None:
    check("read_aloud", {"action": "play", "level": 1, "rate": 1}, source="browser")
