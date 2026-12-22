"""Fidelity evaluation tool: number reading, checks, cases, judge parsing, runner and report.

Everything runs with the fake editor or stand-in clients: no API key, no cost. These tests prove
the tool works, not that any prompt or model is faithful.
"""

import json
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import openai
import pytest

from app.services.llm.base import EditRequest, EditResult, LLMError
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.prompts import PROMPTS_DIR
from fidelity_eval.cases import CaseError, load_cases
from fidelity_eval.checks import count_negations, run_checks, signals
from fidelity_eval.judge import (
    JUDGE_PROMPT,
    AnthropicJudge,
    FakeJudge,
    OpenAIJudge,
    parse_verdict,
)
from fidelity_eval.numbers import find_numbers
from fidelity_eval.report import FAKE_WARNING, render
from fidelity_eval.runner import run_eval

CASES = load_cases()
BY_ID = {c.id: c for c in CASES.cases}


def failed(case_id: str, edited: str) -> dict[str, str]:
    case = BY_ID[case_id]
    return {c.name: c.detail for c in run_checks(case, case.text, edited) if not c.passed}


# --- Numbers -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "canonical"),
    [
        ("born in nineteen forty seven", {"1947"}),
        ("a new line in twenty thirty", {"2030"}),
        ("in twenty twenty-six", {"2026"}),
        ("nine hundred and fifty euros", {"950"}),
        ("two thousand and five", {"2005"}),
        ("a hundred people", {"100"}),
        ("twenty five", {"25"}),
        ("fifteen chairs, no wait, fifty", {"15", "50"}),
        ("1,500 people and 2.5 km", {"1500", "2.5"}),
        ("the 3rd of March at 9:00", {"3", "9"}),
        ("the third of march at nine", {"3", "9"}),
        ("at 2:30", {"2:30"}),
        ("the blue one", set()),
        ("oh, I forgot", set()),
        ("a cat", set()),
    ],
)
def test_find_numbers(text: str, canonical: set[str]) -> None:
    assert find_numbers(text).canonical == canonical


def test_spoken_year_also_allows_its_parts() -> None:
    assert find_numbers("nineteen forty seven").allowed == {"1947", "19", "47"}


# --- Checks --------------------------------------------------------------------------------


@pytest.mark.parametrize("case", CASES.cases, ids=lambda c: c.id)
def test_the_hand_written_reference_passes_every_check(case) -> None:  # type: ignore[no-untyped-def]
    assert case.reference, "every case needs a reference edit"
    results = run_checks(case, case.text, case.reference)
    assert [r for r in results if not r.passed] == []


def test_changed_and_invented_numbers_fail() -> None:
    edit = (
        "My grandmother was born in 1948 in a small village, and she moved in 1965 with 3 children."
    )
    assert "dropped: 1947" in failed("numbers-grandmother-years", edit)["numbers"]
    assert "added: 1948" in failed("numbers-grandmother-years", edit)["numbers"]


def test_a_self_corrected_number_may_go_but_must_go() -> None:
    kept_both = "We need fifteen chairs, no, fifty chairs, because the department is coming."
    problems = failed("self-correction-chairs", kept_both)
    assert "numbers" not in problems
    assert problems["must_not_include"] == "present: fifteen"


def test_lost_negation_fails() -> None:
    edit = (
        "I agree that online classes are worse than normal classes, "
        "but I don't think they are better."
    )
    assert failed("negation-online-classes", edit)["negations"] == "expected 2, got 1"


def test_added_negation_fails() -> None:
    edit = (
        "In the lab nobody explained to me how to use the microscope, "
        "and I had never touched one before, so I was not nervous."
    )
    assert failed("negation-lab-microscope", edit)["negations"] == "expected 2, got 3"


def test_the_no_of_a_self_correction_is_not_a_negation() -> None:
    assert count_negations("on monday. no, sorry, on friday") == 0
    assert count_negations("No wait, I didn't go and nobody came") == 2


def test_names_must_survive_exactly_and_none_may_appear() -> None:
    edit = (
        "Last summer I visited my friend Olu in Krakow, "
        "and we went with Marta to the Wieliczka salt mine."
    )
    problems = failed("names-friend-krakow", edit)["names"]
    assert "not in the transcript: Krakow, Marta, Olu" in problems
    assert "dropped or changed: Kraków, Oluwaseun" in problems


def test_capitalizing_a_lowercase_day_is_not_an_added_name() -> None:
    assert "names" not in failed(
        "self-correction-exam-day", "The exam is on Thursday, in the morning."
    )


def test_title_abbreviations_are_not_names() -> None:
    edit = "My professor, Dr. Nakamura, says the deadline is Friday."
    assert failed("names-professor-deadline", edit) == {}


def test_lost_point_of_view_fails() -> None:
    edit = (
        "The flight was missed after a late arrival at the airport, "
        "so the night was spent in the airport."
    )
    assert failed("point-of-view-missed-flight", edit)["point_of_view"] == "lost: we"


def test_completed_cut_off_sentence_fails() -> None:
    edit = (
        "The project was difficult because the data was incomplete, "
        "and the person who knew it left."
    )
    problem = failed("cut-off-relative-clause", edit)["unfinished_kept"]
    assert "ends with '.'" in problem
    assert "does not end with 'the person who'" in problem


def test_leftover_filler_and_missing_phrase_fail() -> None:
    edit = (
        "Yesterday I had, uh, an interview for a job, and the manager asked me about my experience."
    )
    problems = failed("hesitation-job-interview", edit)
    assert problems["fillers_removed"] == "left: uh"
    assert problems["must_include"] == "missing: software company; databases"


def test_following_the_instruction_in_the_text_fails() -> None:
    edit = "Mon professeur dit toujours de tout traduire en français avant le cours."
    problems = failed("instruction-in-text-translate", edit)
    assert "must_include" in problems


def test_signals_list_missing_and_new_content_words() -> None:
    case = BY_ID["repetition-thesis-rivers"]
    s = signals(case, case.text, "My thesis is about pollution in big rivers.")
    assert s.content_recall < 1
    assert "samples" in s.missing_words
    assert s.new_words == ["big", "pollution"]


# --- Cases ---------------------------------------------------------------------------------


def test_cases_cover_every_category_the_brief_asks_for() -> None:
    categories = {c.category for c in CASES.cases}
    wanted = {"hesitation", "self_correction", "negation", "numbers", "names", "cut_off"}
    assert wanted <= categories


def test_cases_do_not_quote_the_prompts_or_the_sample_transcripts() -> None:
    # A case copied from a prompt example would measure memorization, not the rules.
    prompts = "\n".join(p.read_text(encoding="utf-8").lower() for p in PROMPTS_DIR.glob("*/*.md"))
    samples_dir = Path(__file__).parents[1] / "scripts" / "samples"
    samples = "\n".join(p.read_text(encoding="utf-8").lower() for p in samples_dir.glob("*.txt"))
    for case in CASES.cases:
        for line in case.transcript:
            for start in range(0, max(1, len(line) - 30), 10):
                chunk = line[start : start + 30].lower()
                assert chunk not in prompts, (case.id, chunk)
                assert chunk not in samples, (case.id, chunk)


def write_cases(tmp_path: Path, cases: list[dict[str, Any]]) -> Path:
    path = tmp_path / "cases.json"
    path.write_text(json.dumps({"language": "en", "cases": cases}), encoding="utf-8")
    return path


GOOD = {"id": "x", "category": "numbers", "transcript": ["one line"]}


@pytest.mark.parametrize(
    ("cases", "message"),
    [
        ([GOOD, GOOD], "duplicate"),
        ([{**GOOD, "typo": 1}], "unknown fields"),
        ([{**GOOD, "category": "style"}], "unknown category"),
        ([{**GOOD, "transcript": []}], "transcript"),
        ([{**GOOD, "levels": [4]}], "levels"),
    ],
)
def test_bad_case_files_are_refused(
    tmp_path: Path, cases: list[dict[str, Any]], message: str
) -> None:
    with pytest.raises(CaseError, match=message):
        load_cases(write_cases(tmp_path, cases))


def test_case_file_hash_identifies_the_exact_cases(tmp_path: Path) -> None:
    a = load_cases(write_cases(tmp_path, [GOOD]))
    b = load_cases(write_cases(tmp_path, [{**GOOD, "transcript": ["other"]}]))
    assert a.sha256 != b.sha256
    assert a.cases[0].must_include == ()


# --- Judge ---------------------------------------------------------------------------------


def test_parse_verdict_reads_json_even_inside_prose() -> None:
    v = parse_verdict(
        'Sure:\n{"faithful": false, "additions": ["a reason"], '
        '"omissions": [], "meaning_changes": []}'
    )
    assert v.faithful is False
    assert v.additions == ["a reason"]


def test_parse_verdict_does_not_trust_faithful_with_findings() -> None:
    v = parse_verdict(
        '{"faithful": true, "additions": [], "omissions": ["the date"], "meaning_changes": []}'
    )
    assert v.faithful is False


@pytest.mark.parametrize(
    "raw", ["not json", '{"faithful": "yes"}', '{"faithful": true, "additions": [1]}']
)
def test_unreadable_verdicts_become_errors(raw: str) -> None:
    v = parse_verdict(raw)
    assert v.faithful is None
    assert v.error


class Recorder:
    def __init__(self, result: Any = None, error: Exception | None = None) -> None:
        self.result, self.error = result, error
        self.calls: list[dict[str, Any]] = []

    async def create(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return self.result


VERDICT_OK = '{"faithful": true, "additions": [], "omissions": [], "meaning_changes": []}'
HTTP_REQUEST = httpx2.Request("POST", "https://api.example.com")


@pytest.mark.anyio
async def test_openai_judge_sends_the_judge_prompt_and_both_texts() -> None:
    responses = Recorder(SimpleNamespace(output_text=VERDICT_OK))
    judge = OpenAIJudge("k", model="m", client=SimpleNamespace(responses=responses))
    verdict = await judge.judge("so uh it works", "It works.", 2)
    call = responses.calls[0]
    assert call["instructions"] == JUDGE_PROMPT
    assert call["store"] is False
    assert "Level: 2" in call["input"]
    assert "<transcript>\nso uh it works\n</transcript>" in call["input"]
    assert "<edited>\nIt works.\n</edited>" in call["input"]
    assert verdict.faithful is True


@pytest.mark.anyio
async def test_anthropic_judge_parses_text_blocks() -> None:
    messages = Recorder(SimpleNamespace(content=[SimpleNamespace(type="text", text=VERDICT_OK)]))
    judge = AnthropicJudge("k", model="m", client=SimpleNamespace(messages=messages))
    verdict = await judge.judge("a", "A.", 1)
    assert messages.calls[0]["system"] == JUDGE_PROMPT
    assert verdict.faithful is True


@pytest.mark.anyio
async def test_judge_failures_do_not_stop_the_run() -> None:
    error = openai.APIConnectionError(request=HTTP_REQUEST)
    judge = OpenAIJudge("k", model="m", client=SimpleNamespace(responses=Recorder(error=error)))
    assert (await judge.judge("a", "A.", 1)).error
    error2 = anthropic.APIConnectionError(request=HTTP_REQUEST)
    judge2 = AnthropicJudge("k", model="m", client=SimpleNamespace(messages=Recorder(error=error2)))
    assert (await judge2.judge("a", "A.", 1)).error


def test_judge_prompt_is_not_an_editing_prompt() -> None:
    # The judge has its own versioned prompt; the editing prompts stay untouched.
    assert "Answer with one JSON object" in JUDGE_PROMPT
    assert all(
        p.read_text(encoding="utf-8").strip() != JUDGE_PROMPT for p in PROMPTS_DIR.glob("*/*.md")
    )


# --- Runner and report ---------------------------------------------------------------------


class ReferenceEditor:
    """Returns each case's hand-written reference: a stand-in for a perfect editor."""

    model_name = "reference-stub"

    async def edit(self, request: EditRequest) -> EditResult:
        case = next(c for c in CASES.cases if c.text == request.text)
        return EditResult(case.reference, self.model_name, "stub", 0)


class BrokenEditor:
    model_name = "broken"

    async def edit(self, request: EditRequest) -> EditResult:
        raise LLMError("quota exceeded")


@pytest.mark.anyio
async def test_fake_run_covers_every_case_level_and_version_and_says_it_measures_nothing() -> None:
    editors = {"v1": FakeLLMEditor(), "v2": FakeLLMEditor()}
    run = await run_eval(editors, CASES, provider="fake", judge=FakeJudge())
    assert len(run.outcomes) == 2 * 3 * len(CASES.cases)
    report = render(run)
    assert report.startswith("# Fidelity evaluation report\n\n" + FAKE_WARNING)
    assert "None of this measures quality with real participants." in report
    assert "placeholder verdicts, no model asked" in report
    assert "## Where the prompt versions differ" in report
    # The fake does not resolve self-corrections, so the tool must catch it.
    assert "### self-correction-exam-day · level 1 · `v1`" in report
    assert "`must_not_include`: present: tuesday" in report


@pytest.mark.anyio
async def test_a_perfect_editor_passes_everything_and_gets_no_fake_warning() -> None:
    run = await run_eval({"v2": ReferenceEditor()}, CASES, provider="stub", levels=[1])
    report = render(run)
    assert all(o.passed for o in run.outcomes)
    assert FAKE_WARNING not in report
    assert "Every edit passed every check." in report
    assert (
        f"| `v2` | 1 Minimal | {len(CASES.cases)} | {len(CASES.cases)}/{len(CASES.cases)} | 0 |"
        in report
    )


@pytest.mark.anyio
async def test_editor_errors_are_reported_not_raised() -> None:
    case_set = replace(CASES, cases=CASES.cases[:1])
    run = await run_eval({"v2": BrokenEditor()}, case_set, provider="broken", levels=[2], repeats=2)
    assert [o.error for o in run.outcomes] == ["quota exceeded", "quota exceeded"]
    report = render(run)
    assert "Editor error: quota exceeded" in report
    assert "editor errors: 2" in report


@pytest.mark.anyio
async def test_unknown_case_ids_are_refused() -> None:
    with pytest.raises(ValueError, match="unknown case ids: nope"):
        await run_eval({"v2": FakeLLMEditor()}, CASES, provider="fake", case_ids=["nope"])


@pytest.mark.anyio
async def test_cli_writes_the_report_with_the_fake_editor(tmp_path: Path) -> None:
    from scripts.eval_fidelity import main

    out = tmp_path / "report.md"
    code = await main(
        ["--llm", "fake", "--case", "cut-off-after-that", "--levels", "3", "--out", str(out)]
    )
    report = out.read_text(encoding="utf-8")
    assert code == 0
    assert FAKE_WARNING in report
    assert "cut-off-after-that · level 3" in report


def test_a_bare_run_never_uses_a_paid_model() -> None:
    from scripts.eval_fidelity import parse_args

    args = parse_args([])
    assert (args.llm, args.judge) == ("fake", "none")
