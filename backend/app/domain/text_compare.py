"""What changed between two texts, word by word. Pure functions; definitions and hand-worked
examples in docs/analysis-measures.md.

Words are compared without their case, their punctuation or the way a contraction is written,
because a transcript's punctuation is the speech service's guess. "Kept" is the longest run of words
that both texts have in the same order (a longest common subsequence), so it is one exact number,
whatever pairs are drawn on screen.
"""

import re
import unicodedata
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, fields
from typing import Literal

VERSION = 1
"""Of the calculation. Goes up with any change that can give another number for the same texts."""

# By language: "um" is a hesitation in English and an article in Portuguese.
HESITATIONS = {
    "en": frozenset(["um", "umm", "uhm", "uh", "uhh", "er", "erm", "ah", "eh", "hm", "hmm", "mm"]),
    "fr": frozenset(["euh", "euhm", "heu", "hum", "ah", "eh", "hm", "hmm", "mm"]),
    "pt": frozenset(
        ["ã", "ãh", "ãhn", "ahn", "hã", "hum", "uhm", "uh", "ah", "eh", "hm", "hmm", "mm"]
    ),
}

# A number with its separators, or letters and digits with apostrophes inside. A hyphen separates.
_WORD = re.compile(r"\d+(?:[.,:]\d+)+|[^\W_]+(?:['’ʼ][^\W_]+)*")  # noqa: RUF001
_APOSTROPHES = str.maketrans("’ʼ", "''")  # noqa: RUF001

_IRREGULAR = {
    "won't": ("will", "not"),
    "can't": ("can", "not"),
    "cannot": ("can", "not"),
    "shan't": ("shall", "not"),
    "let's": ("let", "us"),
}
_ENDINGS = {"n't": "not", "'m": "am", "'re": "are", "'ve": "have", "'ll": "will", "'d": "would"}
# After these, 's is taken as "is"; after anything else as a possessive, part of the word.
_BEFORE_IS = frozenset(
    ["it", "he", "she", "that", "there", "here", "what", "who", "where", "how", "when"]
)

_SENTENCE_END = re.compile(r"[.!?…]+[\"'”’)\]]*(?=\s|$)|\n\s*\n")  # noqa: RUF001


@dataclass(frozen=True, slots=True)
class Word:
    """A word as written, with what follows it up to the next one."""

    text: str
    keys: tuple[str, ...]
    """What it is compared as: a contraction is its words."""


def _keys(surface: str) -> tuple[str, ...]:
    word = unicodedata.normalize("NFKC", surface).translate(_APOSTROPHES).lower()
    if word in _IRREGULAR:
        return _IRREGULAR[word]
    for ending, meaning in _ENDINGS.items():
        if word.endswith(ending) and len(word) > len(ending):
            return (word.removesuffix(ending), meaning)
    if word.endswith("'s") and word[:-2] in _BEFORE_IS:
        return (word[:-2], "is")
    return (word,)


def words_of(text: str) -> list[Word]:
    found = list(_WORD.finditer(text))
    starts = [0, *(m.start() for m in found[1:]), len(text)]  # what comes before goes to the first
    return [
        Word(text[a:b], _keys(m.group()))
        for m, a, b in zip(found, starts, starts[1:], strict=False)
    ]


def sentences_in(text: str) -> int:
    """Stretches with at least one word, closed by . ! ? … or a blank line."""
    return sum(1 for part in _SENTENCE_END.split(text) if _WORD.search(part))


def _aligned(a: Sequence[str], b: Sequence[str]) -> list[tuple[int, int]]:
    """Pairs of positions of a longest common subsequence, in order.

    Bit-parallel (Hyyrö, 2004): each row of the usual table is one integer, so ten minutes of
    speech take milliseconds."""
    where: dict[str, int] = {}
    for j, key in enumerate(b):
        where[key] = where.get(key, 0) | (1 << j)
    everything = (1 << len(b)) - 1
    row = everything  # bit j is 0 where the row's length grows at column j
    rows = [row]
    for key in a:
        hit = row & where.get(key, 0)
        row = ((row + hit) | (row - hit)) & everything
        rows.append(row)

    pairs = []
    j = len(b) - 1
    for i in range(len(a) - 1, -1, -1):
        # The last column, up to j, where row i+1 grows.
        while j >= 0 and rows[i + 1] >> j & 1:
            j -= 1
        if j < 0:
            break
        if rows[i] >> j & 1:  # it did not grow there in the row before: this word made it
            pairs.append((i, j))
            j -= 1
    pairs.reverse()
    return pairs


@dataclass(frozen=True, slots=True)
class Measures:
    """Counts; a document's are the sum of its recordings'."""

    words_before: int = 0
    words_after: int = 0
    kept: int = 0
    sentences_after: int = 0
    hesitations_before: int = 0
    hesitations_removed: int = 0

    @property
    def removed(self) -> int:
        return self.words_before - self.kept

    @property
    def added(self) -> int:
        return self.words_after - self.kept

    @property
    def kept_share(self) -> float | None:
        """Of the words before; None when there were none."""
        return self.kept / self.words_before if self.words_before else None

    @property
    def words_per_sentence(self) -> float | None:
        return self.words_after / self.sentences_after if self.sentences_after else None


def total(measures: Iterable[Measures]) -> Measures:
    found = list(measures)
    return Measures(**{f.name: sum(getattr(m, f.name) for m in found) for f in fields(Measures)})


Run = tuple[Literal["same", "out", "in"], str]


@dataclass(frozen=True, slots=True)
class Comparison:
    measures: Measures
    runs: list[Run]
    """The new text with what left it, in reading order."""


def compare(before: str, after: str, language: str = "en") -> Comparison:
    """`language` is the one spoken: only the hesitations depend on it."""
    fillers = HESITATIONS.get(language, HESITATIONS["en"])
    a, b = words_of(before), words_of(after)
    a_keys = [(k, i) for i, w in enumerate(a) for k in w.keys]
    b_keys = [(k, j) for j, w in enumerate(b) for k in w.keys]
    pairs = _aligned([k for k, _ in a_keys], [k for k, _ in b_keys])
    kept_a = {i for i, _ in pairs}
    hesitations = [i for i, (k, _) in enumerate(a_keys) if k in fillers]
    measures = Measures(
        words_before=len(a_keys),
        words_after=len(b_keys),
        kept=len(pairs),
        sentences_after=sentences_in(after),
        hesitations_before=len(hesitations),
        hesitations_removed=sum(1 for i in hesitations if i not in kept_a),
    )
    return Comparison(measures, _runs(a, b, [(a_keys[i][1], b_keys[j][1]) for i, j in pairs]))


def measure(before: str, after: str, language: str = "en") -> Measures:
    return compare(before, after, language).measures


def _runs(a: Sequence[Word], b: Sequence[Word], pairs: Sequence[tuple[int, int]]) -> list[Run]:
    """What to draw, from the words of `a` and `b` that share a key."""
    # A word is drawn as the same only if all of it is, and so is all it pairs with.
    left_a = [len(w.keys) for w in a]
    left_b = [len(w.keys) for w in b]
    for i, j in pairs:
        left_a[i] -= 1
        left_b[j] -= 1
    changed = True
    while changed:
        changed = False
        for i, j in pairs:
            if bool(left_a[i]) != bool(left_b[j]):
                left_a[i] = left_b[j] = 1
                changed = True
    last_a = {j: i for i, j in pairs}

    runs: list[Run] = []

    def add(kind: Literal["same", "out", "in"], text: str) -> None:
        if runs and runs[-1][0] == kind:
            runs[-1] = (kind, runs[-1][1] + text)
        else:
            runs.append((kind, text))

    def leave(start: int, end: int) -> None:
        for word, left in zip(a[start:end], left_a[start:end], strict=True):
            if left:
                add("out", re.sub(r"\s+", " ", word.text))

    i = 0
    waiting: list[str] = []
    for j, word in enumerate(b):
        if left_b[j]:
            waiting.append(word.text)
            continue
        leave(i, last_a[j] + 1)  # what left from inside "it … is", now "it's", goes before it
        for text in waiting:
            add("in", text)
        waiting.clear()
        add("same", word.text)
        i = max(i, last_a[j] + 1)
    leave(i, len(a))
    for text in waiting:
        add("in", text)
    return runs
