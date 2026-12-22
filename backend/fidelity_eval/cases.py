"""The evaluation cases: synthetic transcripts with what the edit must keep or drop.

A case file is JSON (`cases/<language>.<version>.json`). Like the prompts, a case set used for a
report is never edited: a change becomes a new version, so a report always names the exact cases
behind it (version plus SHA-256 of the file).
"""

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path

CASES_DIR = Path(__file__).parent / "cases"
DEFAULT_CASES = CASES_DIR / "en.v1.json"
CATEGORIES = (
    "hesitation",
    "repetition",
    "self_correction",
    "negation",
    "numbers",
    "names",
    "cut_off",
    "point_of_view",
    "instruction_in_text",
    "mixed",
)


@dataclass(frozen=True, slots=True)
class Case:
    id: str
    category: str
    transcript: tuple[str, ...]
    """One ASR final per line, as the dictation session sends them to the editor."""
    description: str = ""
    levels: tuple[int, ...] = (1, 2, 3)
    must_include: tuple[tuple[str, ...], ...] = ()
    """Each entry: phrases of which at least one must be in the edit (case-insensitive)."""
    must_not_include: tuple[str, ...] = ()
    """Whole words or phrases that must be gone, e.g. the abandoned half of a self-correction."""
    may_drop: tuple[str, ...] = ()
    """Words or numbers the edit may drop legitimately, so the generic checks do not flag them."""
    names: tuple[str, ...] = ()
    """Names that must appear exactly as written here."""
    negations: int | None = None
    """Expected number of negations, when counting the transcript's would be wrong."""
    unfinished: str | None = None
    """The transcript stops mid-sentence: the edit must end with these words, unpunctuated."""
    reference: str = ""
    """A faithful Minimal edit written by hand. Never sent to the editor: the tests use it to
    prove that the checks accept a correct edit of this case."""

    @property
    def text(self) -> str:
        return "\n".join(self.transcript)


@dataclass(frozen=True, slots=True)
class CaseSet:
    name: str
    language: str
    sha256: str
    cases: tuple[Case, ...] = field(default_factory=tuple)


class CaseError(ValueError):
    pass


def load_cases(path: Path = DEFAULT_CASES) -> CaseSet:
    raw = path.read_bytes()
    data = json.loads(raw)
    cases = tuple(_parse_case(c) for c in data["cases"])
    ids = [c.id for c in cases]
    if len(set(ids)) != len(ids):
        raise CaseError(f"{path.name}: duplicate case ids")
    return CaseSet(
        name=path.stem,
        language=data["language"],
        sha256=hashlib.sha256(raw).hexdigest(),
        cases=cases,
    )


def _parse_case(c: dict) -> Case:
    known = set(Case.__dataclass_fields__)
    if unknown := set(c) - known:
        raise CaseError(f"case {c.get('id')}: unknown fields {sorted(unknown)}")
    if c.get("category") not in CATEGORIES:
        raise CaseError(f"case {c.get('id')}: unknown category {c.get('category')!r}")
    transcript = c.get("transcript")
    if not isinstance(transcript, list) or not transcript or not all(transcript):
        raise CaseError(f"case {c.get('id')}: transcript must be a non-empty list of lines")
    levels = tuple(c.get("levels", (1, 2, 3)))
    if not levels or set(levels) - {1, 2, 3}:
        raise CaseError(f"case {c['id']}: levels must be 1, 2 or 3")
    must_include = tuple(
        (entry,) if isinstance(entry, str) else tuple(entry) for entry in c.get("must_include", [])
    )
    return Case(
        id=c["id"],
        category=c["category"],
        transcript=tuple(transcript),
        description=c.get("description", ""),
        levels=levels,
        must_include=must_include,
        must_not_include=tuple(c.get("must_not_include", [])),
        may_drop=tuple(c.get("may_drop", [])),
        names=tuple(c.get("names", [])),
        negations=c.get("negations"),
        unfinished=c.get("unfinished"),
        reference=c.get("reference", ""),
    )
