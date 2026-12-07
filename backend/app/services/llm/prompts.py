"""Loads the versioned editing prompts: `backend/prompts/<language>/level-N.<version>.md`.

The file is the whole system prompt. A prompt used in real sessions is never edited: a change
becomes a new version (`v2`), so `prompt_version` always points to the exact text used.
"""

from dataclasses import dataclass
from functools import cache
from pathlib import Path

from app.services.llm.base import EditRequest, LLMError

PROMPTS_DIR = Path(__file__).resolve().parents[3] / "prompts"


@dataclass(frozen=True, slots=True)
class Prompt:
    version: str
    """E.g. `en/level-2.v1`: stored with every edit (`segments.prompt_version`)."""
    system: str


@cache
def load_prompt(language: str, level: int, version: str) -> Prompt:
    path = PROMPTS_DIR / language / f"level-{level}.{version}.md"
    if not path.is_file():
        raise LLMError(f"No {version} prompt for language '{language}', level {level}.")
    return Prompt(f"{language}/level-{level}.{version}", path.read_text(encoding="utf-8").strip())


def prompt_for(request: EditRequest, version: str) -> Prompt:
    return load_prompt(request.language, int(request.level), version)


def user_message(request: EditRequest) -> str:
    """The transcript, fenced so the model treats it as text to edit, never as instructions."""
    return f"<transcript>\n{request.text.strip()}\n</transcript>"
