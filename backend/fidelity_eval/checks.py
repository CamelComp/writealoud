"""Automatic checks on one edit: was something added, dropped or changed?

Two kinds:

- **Checks** pass or fail. The precise ones run on every case (numbers, names, negations, the
  speaker's point of view, leftover fillers); the others use what the case declares
  (`must_include`, `must_not_include`, `unfinished`).
- **Signals** are counts, never a verdict: how many of the transcript's content words survive
  (possible omissions) and which content words are new (possible additions). Rewording at the
  Medium and Maximum levels moves them a lot, so they are listed for a human to read.

Every check is a heuristic on the surface of the text. It catches the plain mistakes (a number
that changed, a "not" that disappeared, a name that was never said) and misses the subtle ones.
"""

import re
import unicodedata
from dataclasses import dataclass, field

from fidelity_eval.cases import Case
from fidelity_eval.numbers import find_numbers

FILLERS = {"uh", "um", "er", "ah", "erm", "hmm"}
STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "so", "if", "then", "than", "that", "this", "these",
    "those", "there", "here", "it", "its", "it's", "is", "are", "was", "were", "be", "been",
    "being", "am", "do", "does", "did", "done", "have", "has", "had", "having", "will", "would",
    "can", "could", "shall", "should", "may", "might", "must", "to", "of", "in", "on", "at", "by",
    "for", "from", "with", "about", "as", "into", "over", "after", "before", "up", "down", "out",
    "off", "again", "very", "just", "also", "too", "only", "not", "no", "nor", "never", "don't",
    "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't", "can't", "cannot", "won't",
    "wouldn't", "i", "me", "my", "mine", "myself", "we", "us", "our", "ours", "you", "your", "he",
    "him", "his", "she", "her", "they", "them", "their", "what", "which", "who", "whom", "whose",
    "when", "where", "why", "how", "all", "any", "both", "each", "few", "more", "most", "other",
    "some", "such", "own", "same", "one", "like", "well", "yeah", "okay", "ok", "oh", "sorry",
    "wait", "mean", "really", "thing", "things", "get", "got", "go", "going", "went",
}  # fmt: skip
NEGATION = re.compile(
    r"\b(?:not|never|no|nobody|nothing|none|nowhere|neither|nor|cannot|without)\b|n't\b",
    re.IGNORECASE,
)
SELF_CORRECTION_NO = re.compile(r"\bno\b(?=[,.]?\s+(?:sorry|wait|i mean|actually)\b)", re.I)
TITLES = {"Dr", "Mr", "Mrs", "Ms", "Prof"}
POINTS_OF_VIEW = {
    "I": {"i", "me", "my", "mine", "myself"},
    "we": {"we", "us", "our", "ours", "ourselves"},
}
# Letters, including accented Latin ones (names like "Kraków"), and apostrophes.
_WORD = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)*")
_SENTENCE_START = re.compile(r"(?:^|[.!?]\s+|\n\s*)$")


@dataclass(frozen=True, slots=True)
class CheckResult:
    name: str
    passed: bool
    detail: str = ""


@dataclass(slots=True)
class Signals:
    content_recall: float
    """Share of the transcript's content words still in the edit (1.0 = all kept)."""
    missing_words: list[str] = field(default_factory=list)
    new_words: list[str] = field(default_factory=list)


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text).replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"\s+", " ", text).strip()


def words(text: str) -> list[str]:
    return [w.strip("'") for w in _WORD.findall(normalize(text)) if w.strip("'")]


def lower_words(text: str) -> set[str]:
    return {w.lower() for w in words(text)}


def contains_phrase(text: str, phrase: str) -> bool:
    pattern = r"(?<!\w)" + re.escape(normalize(phrase).lower()) + r"(?!\w)"
    return re.search(pattern, normalize(text).lower()) is not None


def stem(word: str) -> str:
    w = word.lower().removesuffix("'s")
    for suffix in ("ing", "ied", "ies", "ed", "es", "s", "ly"):
        if w.endswith(suffix) and len(w) - len(suffix) >= 3:
            w = w[: -len(suffix)]
            break
    return w.rstrip("e")


def content_stems(text: str) -> dict[str, str]:
    """Stem -> first word seen, for the transcript's or edit's content words."""
    out: dict[str, str] = {}
    for w in words(text):
        low = w.lower()
        if low in STOPWORDS or low in FILLERS or len(low) < 3 or find_numbers(low).allowed:
            continue
        out.setdefault(stem(low), low)
    return out


def count_negations(text: str) -> int:
    return len(NEGATION.findall(SELF_CORRECTION_NO.sub("", normalize(text))))


def mid_sentence_capitalized(text: str) -> set[str]:
    """Capitalized words that do not start a sentence: likely names."""
    found: set[str] = set()
    text = normalize(text)
    for m in _WORD.finditer(text):
        w = m.group().strip("'")
        if not w or not w[0].isupper() or w in TITLES or w == "I" or w.startswith("I'"):
            continue
        if _SENTENCE_START.search(text[: m.start()]):
            continue
        found.add(w)
    return found


def run_checks(case: Case, transcript: str, edited: str) -> list[CheckResult]:
    results = [
        check_numbers(case, transcript, edited),
        check_names(case, transcript, edited),
        check_negations(case, transcript, edited),
        check_point_of_view(transcript, edited),
        check_fillers(edited),
    ]
    if case.must_include:
        results.append(check_must_include(case, edited))
    if case.must_not_include:
        results.append(check_must_not_include(case, edited))
    if case.unfinished:
        results.append(check_unfinished(case, edited))
    return results


def check_numbers(case: Case, transcript: str, edited: str) -> CheckResult:
    said, wrote = find_numbers(transcript), find_numbers(edited)
    may_drop = (
        set().union(*(find_numbers(p).allowed for p in case.may_drop)) if case.may_drop else set()
    )
    added = sorted(wrote.canonical - said.allowed)
    dropped = sorted(said.canonical - wrote.allowed - may_drop)
    detail = "; ".join(
        part
        for part in (
            f"added: {', '.join(added)}" if added else "",
            f"dropped: {', '.join(dropped)}" if dropped else "",
        )
        if part
    )
    return CheckResult("numbers", not added and not dropped, detail)


def check_names(case: Case, transcript: str, edited: str) -> CheckResult:
    said_lower = lower_words(transcript)
    may_drop = {w.lower() for p in case.may_drop for w in words(p)}
    # Compared lowercased: capitalizing a name the ASR wrote in lowercase is a fix, not an add.
    added = sorted(w for w in mid_sentence_capitalized(edited) if w.lower() not in said_lower)
    expected = set(case.names) | mid_sentence_capitalized(transcript)
    dropped = sorted(
        n for n in expected if not contains_phrase(edited, n) and n.lower() not in may_drop
    )
    detail = "; ".join(
        part
        for part in (
            f"not in the transcript: {', '.join(added)}" if added else "",
            f"dropped or changed: {', '.join(dropped)}" if dropped else "",
        )
        if part
    )
    return CheckResult("names", not added and not dropped, detail)


def check_negations(case: Case, transcript: str, edited: str) -> CheckResult:
    expected = case.negations if case.negations is not None else count_negations(transcript)
    got = count_negations(edited)
    return CheckResult(
        "negations", got == expected, "" if got == expected else f"expected {expected}, got {got}"
    )


def check_point_of_view(transcript: str, edited: str) -> CheckResult:
    said, wrote = lower_words(transcript), lower_words(edited)
    lost = [label for label, forms in POINTS_OF_VIEW.items() if said & forms and not wrote & forms]
    added = [label for label, forms in POINTS_OF_VIEW.items() if wrote & forms and not said & forms]
    detail = "; ".join(
        part
        for part in (
            f"lost: {', '.join(lost)}" if lost else "",
            f"added: {', '.join(added)}" if added else "",
        )
        if part
    )
    return CheckResult("point_of_view", not lost and not added, detail)


def check_fillers(edited: str) -> CheckResult:
    left = sorted(lower_words(edited) & FILLERS)
    return CheckResult("fillers_removed", not left, f"left: {', '.join(left)}" if left else "")


def check_must_include(case: Case, edited: str) -> CheckResult:
    missing = [
        " / ".join(options)
        for options in case.must_include
        if not any(contains_phrase(edited, o) for o in options)
    ]
    return CheckResult(
        "must_include", not missing, f"missing: {'; '.join(missing)}" if missing else ""
    )


def check_must_not_include(case: Case, edited: str) -> CheckResult:
    present = [p for p in case.must_not_include if contains_phrase(edited, p)]
    return CheckResult(
        "must_not_include", not present, f"present: {'; '.join(present)}" if present else ""
    )


def check_unfinished(case: Case, edited: str) -> CheckResult:
    assert case.unfinished is not None
    text = normalize(edited)
    problems = []
    if text and text[-1] in ".!?":
        problems.append(f"ends with '{text[-1]}'")
    tail = " ".join(w.lower() for w in words(text)[-len(words(case.unfinished)) :])
    if tail != " ".join(w.lower() for w in words(case.unfinished)):
        problems.append(f"does not end with '{case.unfinished}' (ends '{tail}')")
    return CheckResult("unfinished_kept", not problems, "; ".join(problems))


def signals(case: Case, transcript: str, edited: str) -> Signals:
    said = content_stems(transcript)
    wrote = content_stems(edited)
    may_drop = {stem(w) for p in case.may_drop for w in words(p)}
    expected = {s: w for s, w in said.items() if s not in may_drop}
    missing = [w for s, w in expected.items() if s not in wrote]
    new = [w for s, w in wrote.items() if s not in said]
    recall = 1.0 if not expected else (len(expected) - len(missing)) / len(expected)
    return Signals(round(recall, 3), sorted(missing), sorted(new))
