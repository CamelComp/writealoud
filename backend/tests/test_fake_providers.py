from collections.abc import AsyncIterator

import pytest

from app.services.asr.fake import FakeASRService
from app.services.llm.base import EditLevel, EditRequest
from app.services.llm.fake import FakeLLMEditor


async def _audio(chunks: list[bytes]) -> AsyncIterator[bytes]:
    for chunk in chunks:
        yield chunk


@pytest.mark.anyio
async def test_fake_asr_paces_words_on_audio_and_loops_the_script() -> None:
    asr = FakeASRService(("one two", "three"), ms_per_word=100)
    chunks = [b"\x00" * 3200] * 5  # 500 ms → 5 words
    results = [c async for c in asr.transcribe_stream(_audio(chunks))]
    assert [(c.text, c.is_final) for c in results] == [
        ("one", False),
        ("one two", True),
        ("three", True),
        ("one", False),
        ("one two", True),
    ]
    assert (results[1].start_ms, results[1].end_ms) == (0, 200)


@pytest.mark.anyio
async def test_fake_asr_finalizes_pending_words_when_audio_ends() -> None:
    asr = FakeASRService(("one two three",), ms_per_word=100)
    results = [c async for c in asr.transcribe_stream(_audio([b"\x00" * 6400]))]
    assert results[-1].text == "one two"
    assert results[-1].is_final


@pytest.mark.anyio
async def test_fake_llm_cleans_fillers_repetitions_and_punctuates() -> None:
    result = await FakeLLMEditor().edit(
        EditRequest(
            text="so i think uh they they need time\nis that right?", level=EditLevel.MINIMAL
        )
    )
    assert result.text == "So I think they need time. Is that right?"
    assert result.prompt_version == "en/level-1.fake"


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (
            "from Brazil, and, uh, it was founded in 1903",
            "From Brazil, and it was founded in 1903.",
        ),
        ("uh, I think so", "I think so."),
        ("so um the the point", "So the point."),
    ],
)
async def test_fake_editor_drops_fillers_with_their_commas(raw: str, expected: str) -> None:
    request = EditRequest(text=raw, language="en", level=EditLevel(2))
    assert (await FakeLLMEditor().edit(request)).text == expected
