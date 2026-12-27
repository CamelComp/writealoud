"""The comparison against examples counted by hand (docs/analysis-measures.md)."""

import itertools
import random
import time

import pytest

from app.domain.text_compare import Measures, compare, measure, sentences_in, total, words_of


def counts(before: str, after: str) -> tuple[int, int, int]:
    m = measure(before, after)
    return m.kept, m.removed, m.added


@pytest.mark.parametrize(
    ("before", "after", "expected"),
    [
        ("", "", (0, 0, 0)),
        ("", "Hello there.", (0, 0, 2)),
        ("hello there", "", (0, 2, 0)),
        ("so I think its fine", "so I think its fine", (5, 0, 0)),
        # Case and punctuation are not a change of word.
        ("hello there how are you", "Hello there! How are you?", (5, 0, 0)),
        ("a well known fact", "A well-known fact.", (4, 0, 0)),
        ("we met at the cafe", "We met at the café.", (4, 1, 1)),
        # A contraction is its words, whatever the apostrophe.
        ("i do not know", "I don't know.", (4, 0, 0)),
        ("i can not go we will not", "I can’t go; we won’t.", (7, 0, 0)),  # noqa: RUF001
        ("it is here and they are too", "It's here, and they're too.", (7, 0, 0)),
        ("let us go", "Let's go.", (3, 0, 0)),
        ("the dog's bowl", "The dog is bowl", (2, 1, 2)),  # a possessive is not "is"
        ("i do", "I don't", (2, 0, 1)),
        # Repeated words.
        ("we we we go", "We go.", (2, 2, 0)),
        ("the the", "the the the", (2, 0, 1)),
        # Moved words: the longest part in the same order stays, the rest left and came.
        ("yesterday I went home", "I went home yesterday.", (3, 1, 1)),
        ("a b c d", "d c b a", (1, 3, 3)),
        ("one two three", "four five", (0, 3, 2)),
        ("it cost 1,000.50 dollars", "It cost 1,000.50 dollars.", (4, 0, 0)),
        ("... --- !!", "?", (0, 0, 0)),
    ],
)
def test_counted_by_hand(before: str, after: str, expected: tuple[int, int, int]) -> None:
    assert counts(before, after) == expected


SAID = "um so last summer I go to the coast with my family and uh we we stay in a small house"
EDITED = "Last summer, I went to the coast with my family. We stayed in a small house."


def test_the_example_of_the_document() -> None:
    m = measure(SAID, EDITED)
    assert (m.words_before, m.words_after) == (21, 16)
    assert (m.kept, m.removed, m.added) == (14, 7, 2)
    assert m.kept_share == pytest.approx(14 / 21)
    assert (m.sentences_after, m.words_per_sentence) == (2, 8)
    assert (m.hesitations_before, m.hesitations_removed) == (2, 2)


def test_nothing_to_divide_by() -> None:
    m = measure("", "")
    assert m == Measures()
    assert (m.kept_share, m.words_per_sentence) == (None, None)


def test_sentences() -> None:
    assert sentences_in("") == 0
    assert sentences_in("No full stop") == 1
    assert sentences_in('It cost 3.50. "Really?" he said... Yes!') == 4
    assert sentences_in("A title\n\nand a line\nthat goes on") == 2


def test_hesitations_that_stay() -> None:
    m = measure("um well uh yes", "Um, well, yes.")
    assert (m.hesitations_before, m.hesitations_removed) == (2, 1)


@pytest.mark.parametrize(
    ("language", "said", "found"),
    [
        ("pt", "hum um livro ã novo", 2),  # "um" is the article
        ("fr", "euh je heu pars", 2),
        ("en", "um a book", 1),
    ],
)
def test_hesitations_depend_on_the_language(language: str, said: str, found: int) -> None:
    assert measure(said, "", language).hesitations_before == found


def test_a_document_is_the_sum_of_its_recordings() -> None:
    parts = [measure("a b", "a"), measure("c d e", "c d e f.")]
    assert total(parts) == Measures(5, 5, 4, 2, 0, 0)
    assert total([]) == Measures()


def test_what_is_drawn() -> None:
    assert compare("so I go home", "I went home.").runs == [
        ("out", "so "),
        ("same", "I "),
        ("out", "go "),
        ("in", "went "),
        ("same", "home."),
    ]
    # Half a contraction: the whole word left and another came.
    assert compare("I do", "I don't").runs == [("same", "I "), ("out", "do"), ("in", "don't")]
    assert compare("I do not go", "I don't go").runs == [("same", "I don't go")]
    assert compare("", "New.").runs == [("in", "New.")]


def keys(text: str) -> list[str]:
    return [k for w in words_of(text) for k in w.keys]


def test_drawings_hold_both_texts() -> None:
    """Whatever the texts: the new one can be read whole, and every word that left is there."""
    rng = random.Random(6)
    vocabulary = ["a", "b", "c", "it's", "it", "is", "don't", "do", "not", "can't", "D.", "e,\n\n"]
    for _ in range(5000):
        before, after = (
            " ".join(rng.choice(vocabulary) for _ in range(rng.randrange(9))) for _ in "ab"
        )
        found = compare(before, after)
        assert "".join(text for kind, text in found.runs if kind != "out") == after
        same = keys("".join(t for k, t in found.runs if k == "same"))
        out = keys(" ".join(t for k, t in found.runs if k == "out"))
        assert sorted(same + out) == sorted(keys(before))
        assert len(same) <= found.measures.kept


def test_kept_is_the_longest_common_part() -> None:
    """Against the definition, by brute force."""

    def longest(a: str, b: str) -> int:
        def is_in(part: tuple[str, ...]) -> bool:
            rest = iter(b)
            return all(c in rest for c in part)

        return max(n for n in range(len(a) + 1) for p in itertools.combinations(a, n) if is_in(p))

    rng = random.Random(1)
    for _ in range(300):
        a, b = ("".join(rng.choice("abc") for _ in range(rng.randrange(8))) for _ in "ab")
        assert measure(" ".join(a), " ".join(b)).kept == longest(a, b), (a, b)


def test_ten_minutes_of_speech_take_no_time() -> None:
    rng = random.Random(2)
    vocabulary = [f"w{n}" for n in range(300)]
    before = " ".join(rng.choice(vocabulary) for _ in range(2_500))
    after = " ".join(w for w in before.split() if rng.random() < 0.8)
    began = time.perf_counter()
    compare(before, after)
    assert time.perf_counter() - began < 1  # about 20 ms; the limit only catches an explosion
