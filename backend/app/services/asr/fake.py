"""Fake ASR for development and tests: ignores what is said and plays a scripted transcript.

It paces itself on the amount of audio received, so it behaves like a live provider: one more
word every `ms_per_word` of audio, and a final at the end of each scripted sentence.
"""

from collections.abc import AsyncIterator

from app.services.asr.base import TranscriptChunk

BYTES_PER_MS = 32  # pcm_s16le, 16 kHz, mono

DEFAULT_SCRIPT = (
    "so I think the main point is uh that students they need more time to write",
    "when they write in a second language they they think in their own language first",
    "and then they translate no sorry they rephrase it in English",
    "this tool lets them say it out loud and see the text take shape",
)


class FakeASRService:
    model_name = "fake"

    def __init__(
        self,
        script: tuple[str, ...] = DEFAULT_SCRIPT,
        ms_per_word: int = 300,
        languages: tuple[str | None, ...] = ("en",),
    ) -> None:
        """`languages`: what an `auto` session detects in each sentence, repeating."""
        self._languages = languages
        self._sentences = [s.split() for s in script]
        self._ms_per_word = ms_per_word

    async def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        received_ms = 0
        emitted = 0
        sentence = 0
        words: list[str] = []
        sentence_start_ms = 0

        async for chunk in audio:
            received_ms += len(chunk) // BYTES_PER_MS
            target_words = received_ms // self._ms_per_word
            while emitted < target_words:
                current = self._sentences[sentence % len(self._sentences)]
                words.append(current[len(words)])
                emitted += 1
                if len(words) == len(current):
                    yield TranscriptChunk(
                        " ".join(words),
                        True,
                        start_ms=sentence_start_ms,
                        end_ms=received_ms,
                        language=self._detected(language, sentence),
                    )
                    sentence += 1
                    words = []
                    sentence_start_ms = received_ms
                else:
                    yield TranscriptChunk(" ".join(words), False)

        if words:
            yield TranscriptChunk(
                " ".join(words),
                True,
                start_ms=sentence_start_ms,
                end_ms=received_ms,
                language=self._detected(language, sentence),
            )

    def _detected(self, language: str, sentence: int) -> str | None:
        return self._languages[sentence % len(self._languages)] if language == "auto" else None
