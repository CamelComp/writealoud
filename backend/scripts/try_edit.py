"""Runs the LLM editor on a transcript at every level, without recording.

    uv run python scripts/try_edit.py                       # both sample transcripts, default LLM
    uv run python scripts/try_edit.py scripts/samples/gremio-part-2.txt --llm anthropic --levels 1 3
    uv run python scripts/try_edit.py --prompt v1 v2        # compare prompt versions

Uses the same settings as the server (`backend/.env`: LLM_ENABLED, API keys, LLM_PROMPT_VERSION).
Each line of a transcript file is one ASR final, as the dictation session sends it. Every call
costs tokens on the real providers (fractions of a cent per call).
"""

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run from anywhere

from app.core.config import get_settings
from app.services.factory import get_llm_registry
from app.services.llm.base import EditLevel, EditRequest, LLMEditor, LLMError
from app.services.registry import ProviderUnavailable

sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]  # Windows console
SAMPLES = sorted((Path(__file__).parent / "samples").glob("*.txt"))


async def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("files", nargs="*", type=Path, default=SAMPLES)
    parser.add_argument("--llm", help="provider id (default: the server's default)")
    parser.add_argument("--levels", nargs="+", type=int, default=[1, 2, 3], choices=[1, 2, 3])
    parser.add_argument("--language", default="en")
    parser.add_argument("--prompt", nargs="+", help="prompt versions (default: LLM_PROMPT_VERSION)")
    args = parser.parse_args()

    settings = get_settings()
    editors: list[LLMEditor] = []
    for version in args.prompt or [settings.llm_prompt_version]:
        registry = get_llm_registry(settings.model_copy(update={"llm_prompt_version": version}))
        try:
            editors.append(registry.create(args.llm)[1])
        except ProviderUnavailable as exc:
            states = ", ".join(f"{p.id}: {p.reason or 'enabled'}" for p in registry.providers)
            print(f"{exc} ({states})", file=sys.stderr)
            return 1
    print(f"# {editors[0].model_name}\n")

    for path in args.files:
        text = path.read_text(encoding="utf-8").strip()
        print(f"## {path.name}\n\n{text}\n")
        for level in args.levels:
            request = EditRequest(text=text, level=EditLevel(level), language=args.language)
            for editor in editors:
                await run(editor, request)
    return 0


async def run(editor: LLMEditor, request: EditRequest) -> None:
    name = request.level.name.title()
    try:
        result = await editor.edit(request)
    except LLMError as exc:
        print(f"### {name}: FAILED · {exc}\n")
        return
    tokens = f"{result.input_tokens} in / {result.output_tokens} out"
    print(f"### {name} · {result.prompt_version} · {result.latency_ms} ms · {tokens}\n")
    print(f"{result.text}\n")


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
