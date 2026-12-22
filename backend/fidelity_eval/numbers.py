"""Finds the numbers in a text, written as digits or as English words.

Good enough for the checks, not a general parser: cardinals up to the thousands ("two hundred and
fifty"), ordinals ("third", "3rd"), spoken years ("nineteen forty seven", "twenty thirty") and
clock hours ("9:00"). Numbers are compared as normalized strings ("1500", "2.5").
"""

import re
from dataclasses import dataclass

UNITS = {
    "zero": 0, "oh": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6,
    "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
    "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19,
}  # fmt: skip
TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
    "eighty": 80, "ninety": 90,
}  # fmt: skip
ORDINALS = {
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7,
    "eighth": 8, "ninth": 9, "tenth": 10, "eleventh": 11, "twelfth": 12, "thirteenth": 13,
    "fourteenth": 14, "fifteenth": 15, "sixteenth": 16, "seventeenth": 17, "eighteenth": 18,
    "nineteenth": 19, "twentieth": 20, "thirtieth": 30,
}  # fmt: skip
SCALES = {"hundred": 100, "thousand": 1000}

_TOKEN = re.compile(r"\d+(?:[.,]\d+)*(?::\d{2})?(?:st|nd|rd|th)?|[a-z]+", re.IGNORECASE)
_DIGITS = re.compile(r"^(\d+(?:[.,]\d+)*)(?::(\d{2}))?(?:st|nd|rd|th)?$", re.IGNORECASE)


@dataclass(frozen=True, slots=True)
class NumbersFound:
    canonical: frozenset[str]
    """One reading per number: "nineteen forty seven" is 1947."""
    allowed: frozenset[str]
    """Every plausible reading: "nineteen forty seven" is 1947, 19 and 47."""


def find_numbers(text: str) -> NumbersFound:
    canonical: set[str] = set()
    allowed: set[str] = set()
    run: list[str] = []

    def flush() -> None:
        if run:
            c, a = _read_words(run)
            canonical.update(c)
            allowed.update(a)
            run.clear()

    for token in _TOKEN.findall(text):
        low = token.lower()
        if m := _DIGITS.match(token):
            flush()
            value = _normalize_digits(m.group(1))
            if m.group(2) not in (None, "00"):
                value = f"{value}:{m.group(2)}"
            canonical.add(value)
            allowed.add(value)
        elif low == "oh" and not run:
            flush()  # "oh, I forgot": an interjection, not a zero
        elif low in UNITS or low in TENS or low in SCALES or low in ORDINALS:
            run.append(low)
        elif low == "and" and run and run[-1] in SCALES:
            continue  # "two hundred and fifty"
        elif low == "a" and not run:
            run.append("a")  # "a hundred", dropped below if no scale follows
        else:
            flush()
    flush()
    return NumbersFound(frozenset(canonical), frozenset(allowed))


def _normalize_digits(raw: str) -> str:
    # "1,500" -> "1500"; "2.5" stays; "1.500" (thousands dot) is rare in English, read as 1500.
    if re.fullmatch(r"\d{1,3}(?:,\d{3})+", raw) or re.fullmatch(r"\d{1,3}(?:\.\d{3})+", raw):
        return raw.replace(",", "").replace(".", "")
    return raw.replace(",", ".").lstrip("0") or "0"


def _read_words(words: list[str]) -> tuple[set[str], set[str]]:
    """Splits a run of number words into numbers. Returns (canonical, allowed)."""
    if words[0] == "a":
        # "a hundred" is 100; a lone "a" is an article.
        words = ["one", *words[1:]] if len(words) > 1 and words[1] in SCALES else words[1:]
    if not words:
        return set(), set()

    groups: list[int] = []
    has_scale = False
    total, current, last = 0, 0, ""
    started = False

    def close() -> None:
        nonlocal total, current, started
        if started:
            groups.append(total + current)
        total, current, started = 0, 0, False

    for w in words:
        if w in ORDINALS:
            v = ORDINALS[w]
            if started and last in TENS and v < 10:
                current += v
            else:
                close()
                current, started = v, True
            close()
            last = ""
            continue
        if w in SCALES:
            has_scale = True
            scale = SCALES[w]
            if not started:
                current, started = 1, True
            if scale == 100:
                current *= 100
            else:
                total = (total + current) * scale
                current = 0
        elif w in TENS:
            if started and (current % 100 != 0 or last in TENS or last in UNITS):
                close()
            current += TENS[w]
            started = True
        else:  # units and teens
            v = UNITS[w]
            joins = started and ((last in TENS and v < 10) or last in SCALES)
            if started and not joins:
                close()
            current += v
            started = True
        last = w
    close()

    allowed = {str(g) for g in groups}
    lone_one = words == ["one"]
    if len(groups) == 2 and not has_scale and all(10 <= g <= 99 for g in groups):
        year = str(groups[0] * 100 + groups[1])  # "nineteen forty seven", "twenty thirty"
        return {year}, allowed | {year}
    if lone_one:
        return set(), allowed  # "the blue one": a pronoun more often than a number
    return set(allowed), allowed
