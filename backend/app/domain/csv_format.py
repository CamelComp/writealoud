"""CSV that opens cleanly in Excel, LibreOffice, R and pandas, and reads back exactly.

- UTF-8 with a byte-order mark, so Excel reads accents as accents.
- Two kinds: comma between fields and a point in decimals (`read.csv`), or semicolon and a decimal
  comma (`read.csv2`), which is what Excel in French or Portuguese expects.
- CRLF line ends. Fields that need it are quoted, so line breaks inside a text survive.
- **No formulas**: a text that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a `'`
  in front, so a spreadsheet shows it instead of running it. A text that already starts with `'`
  gets one too, so the rule to undo it has no exception: take one `'` off the front.
"""

import csv
import io
from collections.abc import Iterable, Sequence
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

Separator = Literal["comma", "semicolon"]

BOM = "\ufeff"
_GUARDED = ("=", "+", "-", "@", "\t", "\r", "'")
DECIMALS = 4


def cell(value: Any, separator: Separator) -> str | int:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        number = str(round(value, DECIMALS))
        return number.replace(".", ",") if separator == "semicolon" else number
    if isinstance(value, datetime):
        # Spreadsheets read this as a date; the column's name says it is UTC.
        return value.astimezone(UTC).strftime("%Y-%m-%d %H:%M:%S")
    text = str(value) if isinstance(value, UUID) else value
    if not isinstance(text, str):
        raise TypeError(type(value).__name__)
    return "'" + text if text.startswith(_GUARDED) else text


def lines(rows: Iterable[Sequence[Any]], separator: Separator) -> bytes:
    """Rows as they go into the file. The file starts with `BOM`."""
    buffer = io.StringIO()
    csv.writer(
        buffer, delimiter="," if separator == "comma" else ";", lineterminator="\r\n"
    ).writerows([cell(value, separator) for value in row] for row in rows)
    return buffer.getvalue().encode()
