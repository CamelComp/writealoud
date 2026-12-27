"""Which language a recording is in."""

import pytest

from app.core.languages import LANGUAGES, SpokenLanguage, supported
from app.services.llm.prompts import load_prompt


@pytest.mark.parametrize(
    ("code", "language"),
    [
        ("fr", "fr"),
        ("pt-BR", "pt"),
        ("en_us", "en"),
        ("por", "pt"),
        ("FRA", "fr"),
        ("es", None),
        ("", None),
        (None, None),
    ],
)
def test_provider_codes(code: str | None, language: str | None) -> None:
    assert supported(code) == language


def test_a_chosen_language_ignores_what_is_detected() -> None:
    spoken = SpokenLanguage("en", "fr")
    spoken.hear("bonjour tout le monde", "fr")
    assert spoken.current == "en"


def test_auto_starts_at_the_last_language_and_follows_most_of_the_speech() -> None:
    spoken = SpokenLanguage("auto", "pt")
    assert spoken.current == "pt"
    spoken.hear("ok", "en")
    assert spoken.current == "en"
    spoken.hear("je voudrais parler de mon travail", "fra")
    spoken.hear("the meeting", "en")
    assert spoken.current == "fr"


@pytest.mark.parametrize("fallback", [None, "de"])
def test_nothing_usable_detected_means_the_fallback_or_english(fallback: str | None) -> None:
    spoken = SpokenLanguage("auto", fallback)
    spoken.hear("hola a todos", "es")
    spoken.hear("hm", None)
    assert spoken.current == "en"


def test_every_language_has_its_prompts() -> None:
    for language in LANGUAGES:
        for level in (1, 2, 3):
            assert load_prompt(language, level, "v2").system
