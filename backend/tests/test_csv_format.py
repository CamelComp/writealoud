"""What goes into a CSV file comes back the same."""

import csv
import io
from datetime import datetime, timedelta, timezone

import pytest

from app.domain.csv_format import BOM, Separator, cell, lines

TEXTS = [
    'She said "no", twice',
    "a, b; c",
    "two\nlines\r\nand a third",
    "où ça, à Québec? São João ação",
    "👩‍🎓 good 🎉",
    "=1+1",
    "+1",
    "-1",
    "@now",
    "\tindented",
    "\rback",
    "'quoted",
    "'=1+1",
    "",
    " ",
    '"',
    "'",
]


def read(data: bytes, separator: Separator) -> list[list[str]]:
    text = data.decode()
    return list(
        csv.reader(io.StringIO(text, newline=""), delimiter="," if separator == "comma" else ";")
    )


@pytest.mark.parametrize("separator", ["comma", "semicolon"])
def test_texts_come_back_the_same(separator: Separator) -> None:
    rows = read(lines([[text, 1] for text in TEXTS], separator), separator)
    assert [row[0].removeprefix("'") for row in rows] == TEXTS
    assert [row[1] for row in rows] == ["1"] * len(TEXTS)


@pytest.mark.parametrize("text", TEXTS)
def test_no_text_can_start_a_formula(text: str) -> None:
    assert not str(cell(text, "comma")).startswith(("=", "+", "-", "@", "\t", "\r"))


def test_other_values() -> None:
    toronto = timezone(timedelta(hours=-5))
    row = [None, True, False, -3, 0.123456, datetime(2026, 1, 2, 20, 4, 5, tzinfo=toronto)]
    assert lines([row], "comma") == b",true,false,-3,0.1235,2026-01-03 01:04:05\r\n"
    assert lines([row], "semicolon") == b";true;false;-3;0,1235;2026-01-03 01:04:05\r\n"
    assert BOM.encode() == b"\xef\xbb\xbf"
    with pytest.raises(TypeError):
        cell(["a list"], "comma")
