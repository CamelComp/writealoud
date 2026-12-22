"""Runs the editor on every case, level and prompt version, then checks and judges each edit."""

import asyncio
from dataclasses import dataclass, field
from datetime import UTC, datetime

from app.services.llm.base import EditLevel, EditRequest, LLMEditor, LLMError
from fidelity_eval.cases import Case, CaseSet
from fidelity_eval.checks import CheckResult, Signals, run_checks, signals
from fidelity_eval.judge import FidelityJudge, JudgeVerdict


@dataclass(slots=True)
class Outcome:
    case: Case
    level: int
    prompt_version: str
    """The version asked for (`v2`); `result_prompt_version` is what the editor reported."""
    repeat: int
    edited: str | None = None
    error: str | None = None
    result_prompt_version: str = ""
    latency_ms: int = 0
    input_tokens: int | None = None
    output_tokens: int | None = None
    checks: list[CheckResult] = field(default_factory=list)
    signals: Signals | None = None
    verdict: JudgeVerdict | None = None

    @property
    def passed(self) -> bool:
        return self.error is None and all(c.passed for c in self.checks)


@dataclass(slots=True)
class EvalRun:
    provider: str
    model: str
    prompt_versions: list[str]
    case_set: CaseSet
    levels: list[int]
    repeats: int
    judge_model: str | None
    started_at: datetime
    outcomes: list[Outcome] = field(default_factory=list)

    @property
    def is_fake(self) -> bool:
        return self.model == "fake"


async def run_eval(
    editors: dict[str, LLMEditor],
    case_set: CaseSet,
    *,
    provider: str,
    levels: list[int] | None = None,
    repeats: int = 1,
    judge: FidelityJudge | None = None,
    concurrency: int = 4,
    case_ids: list[str] | None = None,
) -> EvalRun:
    """`editors` maps a prompt version to an editor built with it."""
    if not editors:
        raise ValueError("no editor to evaluate")
    levels = levels or [1, 2, 3]
    cases = [c for c in case_set.cases if not case_ids or c.id in case_ids]
    if case_ids and (unknown := set(case_ids) - {c.id for c in cases}):
        raise ValueError(f"unknown case ids: {', '.join(sorted(unknown))}")
    run = EvalRun(
        provider=provider,
        model=next(iter(editors.values())).model_name,
        prompt_versions=list(editors),
        case_set=case_set,
        levels=levels,
        repeats=repeats,
        judge_model=judge.model_name if judge else None,
        started_at=datetime.now(UTC),
    )
    run.outcomes = [
        Outcome(case, level, version, repeat)
        for version in editors
        for case in cases
        for level in levels
        if level in case.levels
        for repeat in range(1, repeats + 1)
    ]
    limit = asyncio.Semaphore(concurrency)

    async def one(outcome: Outcome) -> None:
        async with limit:
            await _evaluate(outcome, editors[outcome.prompt_version], case_set.language, judge)

    await asyncio.gather(*(one(o) for o in run.outcomes))
    return run


async def _evaluate(
    outcome: Outcome, editor: LLMEditor, language: str, judge: FidelityJudge | None
) -> None:
    case = outcome.case
    request = EditRequest(text=case.text, level=EditLevel(outcome.level), language=language)
    try:
        result = await editor.edit(request)
    except LLMError as exc:
        outcome.error = str(exc)
        return
    outcome.edited = result.text
    outcome.result_prompt_version = result.prompt_version
    outcome.latency_ms = result.latency_ms
    outcome.input_tokens = result.input_tokens
    outcome.output_tokens = result.output_tokens
    outcome.checks = run_checks(case, case.text, result.text)
    outcome.signals = signals(case, case.text, result.text)
    if judge is not None:
        outcome.verdict = await judge.judge(case.text, result.text, outcome.level)
