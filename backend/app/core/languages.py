"""The languages a person can dictate in, and which one a recording is in.

This is about what the person says; the language of the site is another matter and never reaches
the server.
"""

from collections import Counter

LANGUAGES = ("en", "fr", "pt")
"""Each has its editing prompts in `backend/prompts/<language>/`."""
DEFAULT_LANGUAGE = "en"
AUTO = "auto"
"""In the dictation `start`: the speech service detects the language."""

# The services answer with a two- or three-letter code, perhaps with a region ("pt-BR").
_THREE_LETTERS = {"eng": "en", "fra": "fr", "fre": "fr", "por": "pt"}


def supported(code: str | None) -> str | None:
    """The code as one of LANGUAGES, or None."""
    if not code:
        return None
    primary = code.lower().replace("_", "-").split("-")[0]
    primary = _THREE_LETTERS.get(primary, primary)
    return primary if primary in LANGUAGES else None


class SpokenLanguage:
    """The language of one recording: the chosen one or, with `auto`, the one most of it is in.

    Counted in characters, so a short phrase in another language does not turn a recording. Until
    something is detected it is `fallback`, the language of the person's last recording."""

    def __init__(self, chosen: str, fallback: str | None = None) -> None:
        self._chosen = None if chosen == AUTO else chosen
        self._fallback = supported(fallback) or DEFAULT_LANGUAGE
        self._heard: Counter[str] = Counter()

    def hear(self, text: str, detected: str | None) -> None:
        if language := supported(detected):
            self._heard[language] += len(text)

    @property
    def current(self) -> str:
        if self._chosen:
            return self._chosen
        return self._heard.most_common(1)[0][0] if self._heard else self._fallback
