"""LLM adapters against stand-in SDK clients, the prompts on disk and the provider list."""

from pathlib import Path
from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import openai
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app
from app.services.llm.anthropic import AnthropicLLMEditor
from app.services.llm.base import EditLevel, EditRequest, LLMError
from app.services.llm.openai import OpenAILLMEditor
from app.services.llm.prompts import PROMPTS_DIR, load_prompt

FAKE_HTTP_REQUEST = httpx2.Request("POST", "https://api.example.com")
REQUEST = EditRequest(text="so i think uh it it works", level=EditLevel.MEDIUM, language="en")


class Recorder:
    """Stands in for `client.responses.create` / `client.messages.create`."""

    def __init__(self, result: Any = None, error: Exception | None = None) -> None:
        self.result = result
        self.error = error
        self.calls: list[dict[str, Any]] = []

    async def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return self.result


def openai_response(text: str, status: str = "completed") -> Any:
    return SimpleNamespace(
        status=status,
        output_text=text,
        incomplete_details=SimpleNamespace(reason="max_output_tokens")
        if status != "completed"
        else None,
        usage=SimpleNamespace(input_tokens=1200, output_tokens=12),
    )


def anthropic_response(text: str, stop_reason: str = "end_turn") -> Any:
    return SimpleNamespace(
        stop_reason=stop_reason,
        content=[SimpleNamespace(type="text", text=text)],
        usage=SimpleNamespace(input_tokens=1300, output_tokens=11),
    )


# --- OpenAI --------------------------------------------------------------------------------


@pytest.mark.anyio
async def test_openai_sends_prompt_without_reasoning_and_returns_metrics() -> None:
    responses = Recorder(openai_response(" I think it works. \n"))
    editor = OpenAILLMEditor("k", client=SimpleNamespace(responses=responses))  # type: ignore[arg-type]
    result = await editor.edit(REQUEST)

    call = responses.calls[0]
    assert call["model"] == "gpt-6-luna"
    assert call["reasoning"] == {"effort": "none"}
    assert call["store"] is False
    assert call["instructions"] == load_prompt("en", 2, "v2").system
    assert call["input"] == "<transcript>\nso i think uh it it works\n</transcript>"
    assert result.text == "I think it works."
    assert result.prompt_version == "en/level-2.v2"
    assert (result.input_tokens, result.output_tokens) == (1200, 12)


@pytest.mark.anyio
async def test_openai_reasoning_effort_follows_the_level() -> None:
    responses = Recorder(openai_response("ok"))
    editor = OpenAILLMEditor(
        "k",
        reasoning_effort={EditLevel.MINIMAL: "low"},
        client=SimpleNamespace(responses=responses),  # type: ignore[arg-type]
    )
    for level in EditLevel:
        await editor.edit(EditRequest(text="hi", level=level))
    assert [c["reasoning"]["effort"] for c in responses.calls] == ["low", "none", "low"]


def test_openai_reasoning_effort_setting_is_checked() -> None:
    settings = Settings(openai_reasoning_effort="none,low", _env_file=None)
    with pytest.raises(ValueError, match="3 values"):
        _ = settings.openai_reasoning_effort_by_level
    with pytest.raises(ValueError, match="Unknown reasoning effort"):
        OpenAILLMEditor("k", reasoning_effort={EditLevel.MAXIMUM: "lots"})


@pytest.mark.anyio
@pytest.mark.parametrize(
    "responses",
    [
        Recorder(openai_response("cut", status="incomplete")),
        Recorder(openai_response("  ")),
        Recorder(error=openai.APIConnectionError(request=FAKE_HTTP_REQUEST)),
    ],
)
async def test_openai_failures_raise_llm_error(responses: Recorder) -> None:
    editor = OpenAILLMEditor("k", client=SimpleNamespace(responses=responses))  # type: ignore[arg-type]
    with pytest.raises(LLMError):
        await editor.edit(REQUEST)


# --- Anthropic -----------------------------------------------------------------------------


@pytest.mark.anyio
async def test_anthropic_sends_prompt_without_thinking_and_returns_metrics() -> None:
    messages = Recorder(anthropic_response("I think it works."))
    editor = AnthropicLLMEditor("k", client=SimpleNamespace(messages=messages))  # type: ignore[arg-type]
    result = await editor.edit(REQUEST)

    call = messages.calls[0]
    assert call["model"] == "claude-haiku-5-5"
    assert call["thinking"] == {"type": "disabled"}
    assert call["system"] == load_prompt("en", 2, "v2").system
    assert call["messages"][0]["content"].startswith("<transcript>")
    assert result.text == "I think it works."
    assert (result.input_tokens, result.output_tokens) == (1300, 11)


@pytest.mark.anyio
@pytest.mark.parametrize(
    "messages",
    [
        Recorder(anthropic_response("cut", stop_reason="max_tokens")),
        Recorder(anthropic_response("I", stop_reason="refusal")),
        Recorder(error=anthropic.APIConnectionError(request=FAKE_HTTP_REQUEST)),
    ],
)
async def test_anthropic_failures_raise_llm_error(messages: Recorder) -> None:
    editor = AnthropicLLMEditor("k", client=SimpleNamespace(messages=messages))  # type: ignore[arg-type]
    with pytest.raises(LLMError):
        await editor.edit(REQUEST)


# --- prompts -------------------------------------------------------------------------------


@pytest.mark.parametrize("version", ["v1", "v2"])
@pytest.mark.parametrize("level", [1, 2, 3])
def test_prompts_exist_for_every_level(level: int, version: str) -> None:
    prompt = load_prompt("en", level, version)
    assert prompt.version == f"en/level-{level}.{version}"
    assert "Never add information" in prompt.system


@pytest.mark.parametrize(
    ("language", "rule"),
    [("fr", "N'ajoute jamais d'information"), ("pt", "Nunca acrescente informação")],
)
def test_french_and_portuguese_prompts_share_their_rules_across_levels(
    language: str, rule: str
) -> None:
    prompts = [load_prompt(language, level, "v2").system for level in (1, 2, 3)]
    shared = {tuple(p.split("\n# ")[:3]) for p in prompts}
    assert len(shared) == 1  # the introduction, what it receives and the rules
    assert len({p.split("\n# ")[3] for p in prompts}) == 3
    assert all(rule in p and "<transcript>" in p for p in prompts)


def test_prompts_do_not_quote_the_test_transcripts() -> None:
    # The sample transcripts measure the prompts; quoting them would leak the answers.
    samples = Path(__file__).parents[1] / "scripts" / "samples"
    phrases = ["Tokyo", "Hamburg", "a team for Germany", "Felipão", "Renato"]
    assert list(samples.glob("*.txt"))
    for path in PROMPTS_DIR.glob("*/*.md"):
        text = path.read_text(encoding="utf-8")
        assert not [p for p in phrases if p in text], path.name


@pytest.mark.anyio
async def test_missing_prompt_is_an_llm_error() -> None:
    editor = OpenAILLMEditor("k", client=SimpleNamespace(responses=Recorder()))  # type: ignore[arg-type]
    with pytest.raises(LLMError, match="language 'de'"):
        await editor.edit(EditRequest(text="hallo", level=EditLevel.MINIMAL, language="de"))


# --- provider list -------------------------------------------------------------------------


def test_llm_provider_list_shows_what_is_enabled() -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        llm_enabled="anthropic,openai,fake", openai_api_key="k", _env_file=None
    )
    body = TestClient(app).get("/llm/providers").json()
    by_id = {p["id"]: p for p in body["providers"]}
    assert list(by_id) == ["openai", "anthropic", "fake"]
    assert by_id["openai"]["label"] == "OpenAI GPT-6 Luna"
    assert by_id["anthropic"]["reason"] == "Missing API key"
    assert body["default"] == "openai"


def test_llm_provider_list_defaults_to_fake() -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None)
    body = TestClient(app).get("/llm/providers").json()
    assert body["default"] == "fake"
    assert [p["id"] for p in body["providers"] if p["enabled"]] == ["fake"]
