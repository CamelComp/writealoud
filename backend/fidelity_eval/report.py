"""Writes an `EvalRun` as a Markdown report that compares prompt versions."""

from collections import defaultdict
from statistics import mean

from fidelity_eval.judge import JUDGE_PROMPT_VERSION
from fidelity_eval.runner import EvalRun, Outcome

CHECK_NAMES = (
    "numbers",
    "names",
    "negations",
    "point_of_view",
    "fillers_removed",
    "must_include",
    "must_not_include",
    "unfinished_kept",
)
LEVEL_NAMES = {1: "Minimal", 2: "Medium", 3: "Maximum"}

FAKE_WARNING = (
    "> **Fake editor: this report measures nothing about quality.** The `fake` provider applies a "
    "few mechanical fixes with regular expressions and ignores the prompt, so every prompt "
    "version gives the same text. A run like this only shows that the tool works."
)
LIMITS = (
    "> The cases are synthetic and few, and the automatic checks are heuristics on the surface of "
    "the text: they catch plain mistakes (a changed number, a lost negation, a name that was "
    "never said) and miss subtle ones. The judge, when used, is another model's opinion, not "
    "ground truth. Read the failing edits before drawing a conclusion. None of this measures "
    "quality with real participants."
)


def render(run: EvalRun) -> str:
    lines = ["# Fidelity evaluation report", ""]
    if run.is_fake:
        lines += [FAKE_WARNING, ">"]
    lines += [LIMITS, ""]
    lines += _run_info(run)
    lines += _summary(run)
    lines += _by_category(run)
    if len(run.prompt_versions) > 1:
        lines += _comparison(run)
    lines += _failures(run)
    lines += _signals(run)
    return "\n".join(lines).rstrip() + "\n"


def _run_info(run: EvalRun) -> list[str]:
    judge = (
        f"{run.judge_model} ({JUDGE_PROMPT_VERSION})"
        + (": placeholder verdicts, no model asked" if run.judge_model == "fake" else "")
        if run.judge_model
        else "none"
    )
    return [
        "## Run",
        "",
        f"- Date: {run.started_at:%Y-%m-%d %H:%M} UTC",
        f"- Editor: `{run.provider}` · model `{run.model}`",
        f"- Prompt versions: {', '.join(f'`{v}`' for v in run.prompt_versions)}",
        f"- Cases: `{run.case_set.name}` ({len({o.case.id for o in run.outcomes})} cases, "
        f"sha256 `{run.case_set.sha256[:12]}`)",
        f"- Levels: {', '.join(str(lv) for lv in run.levels)} · repeats per edit: {run.repeats}",
        f"- Judge: {judge}",
        f"- Edits: {len(run.outcomes)} · editor errors: {sum(1 for o in run.outcomes if o.error)}",
        "",
    ]


def _summary(run: EvalRun) -> list[str]:
    header = ["Prompt", "Level", "Edits", "All checks pass", "Errors"]
    header += [f"`{c}` fails" for c in CHECK_NAMES]
    header += ["Mean content recall"]
    if run.judge_model:
        header += ["Judge: unfaithful / judged"]
    rows = []
    for version in run.prompt_versions:
        for level in run.levels:
            group = [o for o in run.outcomes if o.prompt_version == version and o.level == level]
            if not group:
                continue
            done = [o for o in group if o.error is None]
            row = [
                f"`{version}`",
                f"{level} {LEVEL_NAMES[level]}",
                str(len(group)),
                f"{sum(o.passed for o in group)}/{len(group)}",
                str(len(group) - len(done)),
            ]
            for name in CHECK_NAMES:
                applied = [c for o in done for c in o.checks if c.name == name]
                row.append(
                    f"{sum(not c.passed for c in applied)}/{len(applied)}" if applied else "-"
                )
            recalls = [o.signals.content_recall for o in done if o.signals]
            row.append(f"{mean(recalls):.2f}" if recalls else "-")
            if run.judge_model:
                judged = [o.verdict for o in done if o.verdict and o.verdict.faithful is not None]
                row.append(
                    f"{sum(not v.faithful for v in judged)}/{len(judged)}" if judged else "-"
                )
            rows.append(row)
    return [
        "## Summary",
        "",
        "Fails are counted over the edits where the check applies. Content recall is a signal, "
        "not a verdict: it drops whenever words are rephrased, which Medium and Maximum may do.",
        "",
        *_table(header, rows),
        "",
    ]


def _by_category(run: EvalRun) -> list[str]:
    counts: dict[tuple[str, str], list[bool]] = defaultdict(list)
    for o in run.outcomes:
        counts[(o.case.category, o.prompt_version)].append(o.passed)
    categories = sorted({o.case.category for o in run.outcomes})
    rows = [[c] + [_ratio(counts[(c, v)]) for v in run.prompt_versions] for c in categories]
    header = ["Category", *(f"`{v}`: all checks pass" for v in run.prompt_versions)]
    return ["## By category", "", *_table(header, rows), ""]


def _comparison(run: EvalRun) -> list[str]:
    by_key: dict[tuple[str, int], dict[str, list[bool]]] = defaultdict(lambda: defaultdict(list))
    for o in run.outcomes:
        by_key[(o.case.id, o.level)][o.prompt_version].append(o.passed)
    rows = []
    for (case_id, level), results in sorted(by_key.items()):
        ratios = [_ratio(results.get(v, [])) for v in run.prompt_versions]
        if len(set(ratios)) > 1:
            rows.append([case_id, str(level), *ratios])
    lines = ["## Where the prompt versions differ", ""]
    if not rows:
        return [*lines, "No case and level has a different result between versions.", ""]
    header = ["Case", "Level", *(f"`{v}`" for v in run.prompt_versions)]
    return [*lines, *_table(header, rows), ""]


def _failures(run: EvalRun) -> list[str]:
    failing = [
        o for o in run.outcomes if not o.passed or (o.verdict and o.verdict.faithful is False)
    ]
    lines = ["## Failing edits", ""]
    if not failing:
        return [*lines, "Every edit passed every check.", ""]
    for o in failing:
        lines += [f"### {_title(o)}", "", f"Category: {o.case.category}. {o.case.description}", ""]
        lines += ["Transcript:", "", "```text", o.case.text, "```", ""]
        if o.error:
            lines += [f"Editor error: {o.error}", ""]
            continue
        lines += ["Edit:", "", "```text", o.edited or "", "```", ""]
        lines += [f"- `{c.name}`: {c.detail or 'failed'}" for c in o.checks if not c.passed]
        if o.verdict and o.verdict.faithful is False:
            for label, items in (
                ("additions", o.verdict.additions),
                ("omissions", o.verdict.omissions),
                ("meaning changes", o.verdict.meaning_changes),
            ):
                if items:
                    lines.append(f"- judge, {label}: " + "; ".join(items))
        lines.append("")
    return lines


def _signals(run: EvalRun) -> list[str]:
    rows = [
        [
            o.case.id,
            str(o.level),
            f"`{o.prompt_version}`",
            f"{o.signals.content_recall:.2f}",
            ", ".join(o.signals.missing_words) or "-",
            ", ".join(o.signals.new_words) or "-",
        ]
        for o in run.outcomes
        if o.signals and (o.signals.missing_words or o.signals.new_words)
    ]
    lines = [
        "## Word signals",
        "",
        "Content words of the transcript missing from the edit (possible omissions) and new ones "
        "(possible additions). Rewording and irregular verbs show up here too: read, don't count.",
        "",
    ]
    if not rows:
        return [*lines, "No edit lost or gained a content word.", ""]
    header = ["Case", "Level", "Prompt", "Recall", "Missing", "New"]
    return [*lines, *_table(header, rows), ""]


def _title(o: Outcome) -> str:
    repeat = f" · run {o.repeat}" if o.repeat > 1 else ""
    return f"{o.case.id} · level {o.level} · `{o.prompt_version}`{repeat}"


def _ratio(results: list[bool]) -> str:
    return f"{sum(results)}/{len(results)}" if results else "-"


def _table(header: list[str], rows: list[list[str]]) -> list[str]:
    def cell(value: str) -> str:
        return value.replace("|", "\\|").replace("\n", " ")

    out = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    out += ["| " + " | ".join(cell(v) for v in row) + " |" for row in rows]
    return out
