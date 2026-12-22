"""Fidelity evaluation: runs the LLM editor on synthetic cases and writes a Markdown report.

    uv run python scripts/eval_fidelity.py                          # fake editor, prints the report
    uv run python scripts/eval_fidelity.py --llm openai --prompt v1 v2 --out report.md
    uv run python scripts/eval_fidelity.py --llm anthropic --judge openai --repeats 3 --out r.md
    uv run python scripts/eval_fidelity.py --case cut-off-after-that --levels 3

Uses the same settings as the server (`backend/.env`: LLM_ENABLED, API keys, LLM_PROMPT_VERSION).
A real model runs only when --llm (or --judge) names it; every such call costs tokens, and the
number of calls is printed before the run starts. With the default fake editor the report only
shows that the tool works; it says nothing about the quality of a prompt or model.
See docs/fidelity-eval.md.
"""

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # run from anywhere

from app.core.config import Settings, get_settings
from app.services.factory import get_llm_registry
from app.services.llm.base import LLMEditor
from app.services.registry import ProviderUnavailable
from fidelity_eval.cases import DEFAULT_CASES, load_cases
from fidelity_eval.judge import AnthropicJudge, FakeJudge, FidelityJudge, OpenAIJudge
from fidelity_eval.report import render
from fidelity_eval.runner import run_eval

sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]  # Windows console


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    # Not the server's default: that is usually a paid model, and a bare run must cost nothing.
    parser.add_argument("--llm", default="fake", help="editor provider id (default: fake)")
    parser.add_argument("--prompt", nargs="+", help="prompt versions (default: LLM_PROMPT_VERSION)")
    parser.add_argument("--levels", nargs="+", type=int, default=[1, 2, 3], choices=[1, 2, 3])
    parser.add_argument("--cases", type=Path, default=DEFAULT_CASES, help="case file (JSON)")
    parser.add_argument("--case", nargs="+", dest="case_ids", help="only these case ids")
    parser.add_argument("--repeats", type=int, default=1, help="edits per case and level")
    parser.add_argument("--judge", choices=["none", "fake", "openai", "anthropic"], default="none")
    parser.add_argument("--judge-model", help="judge model (default: that provider's LLM model)")
    parser.add_argument("--concurrency", type=int, default=4)
    parser.add_argument("--out", type=Path, help="write the report here instead of stdout")
    args = parser.parse_args(argv)
    if args.repeats < 1 or args.concurrency < 1:
        parser.error("--repeats and --concurrency must be at least 1")
    return args


def build_editors(
    settings: Settings, provider: str | None, versions: list[str]
) -> tuple[str, dict[str, LLMEditor]]:
    editors: dict[str, LLMEditor] = {}
    chosen = ""
    for version in versions:
        registry = get_llm_registry(settings.model_copy(update={"llm_prompt_version": version}))
        try:
            chosen, editors[version] = registry.create(provider)
        except ProviderUnavailable as exc:
            states = ", ".join(f"{p.id}: {p.reason or 'enabled'}" for p in registry.providers)
            raise SystemExit(f"{exc} ({states})") from exc
    return chosen, editors


def build_judge(settings: Settings, kind: str, model: str | None) -> FidelityJudge | None:
    if kind == "none":
        return None
    if kind == "fake":
        return FakeJudge()
    if kind == "openai":
        key = settings.openai_api_key.get_secret_value()
        if not key:
            raise SystemExit("--judge openai needs OPENAI_API_KEY")
        return OpenAIJudge(key, model=model or settings.openai_llm_model)
    key = settings.anthropic_api_key.get_secret_value()
    if not key:
        raise SystemExit("--judge anthropic needs ANTHROPIC_API_KEY")
    return AnthropicJudge(key, model=model or settings.anthropic_llm_model)


async def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    settings = get_settings()
    case_set = load_cases(args.cases)
    versions = args.prompt or [settings.llm_prompt_version]
    provider, editors = build_editors(settings, args.llm, versions)
    judge = build_judge(settings, args.judge, args.judge_model)

    selected = [c for c in case_set.cases if not args.case_ids or c.id in args.case_ids]
    calls = sum(len(set(c.levels) & set(args.levels)) for c in selected)
    calls *= len(versions) * args.repeats
    judged = f", plus {calls} judge calls" if judge and judge.model_name != "fake" else ""
    print(
        f"{provider} ({editors[versions[0]].model_name}): {calls} editor calls{judged}",
        file=sys.stderr,
    )

    try:
        run = await run_eval(
            editors,
            case_set,
            provider=provider,
            levels=args.levels,
            repeats=args.repeats,
            judge=judge,
            concurrency=args.concurrency,
            case_ids=args.case_ids,
        )
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    report = render(run)
    if args.out:
        args.out.write_text(report, encoding="utf-8")
        print(f"Report written to {args.out}", file=sys.stderr)
    else:
        print(report)
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
