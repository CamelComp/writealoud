# Fidelity evaluation

WriteAloud's editor must never change the meaning of what the person said: nothing added,
nothing said once dropped, the speaker's point of view kept (see the prompts in
`backend/prompts/`). This tool checks that on a fixed set of synthetic transcripts and writes a
Markdown report that compares prompt versions.

> **What it does not do.** The cases are synthetic and few, and the automatic checks are
> heuristics on the surface of the text. A good report does not prove the editor is faithful with
> real participants; it only shows that it does not make the plain mistakes these cases test.
> **With the `fake` editor (the default, and what CI runs) the report measures nothing about
> quality:** the fake ignores the prompt and applies a few regular expressions. No report from a
> real model is committed in this repository; run one and read it.

## Running it

From `backend/`, with the same settings as the server (`.env`: `LLM_ENABLED`, API keys,
`LLM_PROMPT_VERSION`):

```bash
uv run python scripts/eval_fidelity.py                     # fake editor, report on stdout
uv run python scripts/eval_fidelity.py --llm openai --prompt v1 v2 --out report.md
uv run python scripts/eval_fidelity.py --llm anthropic --judge openai --repeats 3 --out report.md
uv run python scripts/eval_fidelity.py --case cut-off-after-that --levels 3
```

| Option            | Meaning                                                                    |
| ----------------- | -------------------------------------------------------------------------- |
| `--llm`           | Editor provider id (`openai`, `anthropic`, `fake`); default `fake`, whatever the server uses, so a real model only runs when named. It must be in `LLM_ENABLED`. |
| `--prompt`        | One or more prompt versions to compare; default `LLM_PROMPT_VERSION`.      |
| `--levels`        | Levels to run (default `1 2 3`).                                           |
| `--cases`         | Case file (default `fidelity_eval/cases/en.v1.json`).                      |
| `--case`          | Only these case ids.                                                       |
| `--repeats`       | Edits per case and level. Real models are not deterministic: use 3 or more before comparing versions. |
| `--judge`         | `none` (default), `fake`, `openai` or `anthropic`.                         |
| `--judge-model`   | Judge model; default: that provider's configured editor model.             |
| `--concurrency`   | Calls in flight at once (default 4).                                       |
| `--out`           | Write the report to a file instead of stdout.                              |

The number of editor (and judge) calls is printed before the run starts. With real providers
every call costs tokens. The tool needs no database and stores nothing; the report file is the
only output. It never reads participant data.

## Cases

`backend/fidelity_eval/cases/en.v1.json`: 19 synthetic transcripts in the style of an English L2
speaker, one ASR final per line, covering hesitations, accidental repetitions,
self-corrections, negations, numbers (spoken years, amounts, dates), names from other languages,
a sentence cut off at the end, the speaker's "we", an instruction inside the dictation, and a
case mixing several. None comes from a participant, and none quotes the prompt examples or
`scripts/samples/` (a test checks both directions).

Each case declares what the edit must keep (`must_include`, `names`), what must go
(`must_not_include`: the abandoned half of a self-correction), what may go without being flagged
(`may_drop`), the expected number of negations when counting the transcript's would be wrong, and
the words an unfinished last sentence must end with (`unfinished`). Each also has a hand-written
faithful Minimal edit (`reference`), never sent to the editor: the tests use it to prove the
checks accept a correct edit.

Like the prompts, a case file used for a report is never edited: copy it to `en.v2.json`. The
report names the case file and its SHA-256.

## Checks

Pass or fail, on every edit:

| Check              | Fails when                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| `numbers`          | The edit has a number the transcript never said, or drops one it said (digits and English number words, including spoken years). |
| `names`            | A capitalized word mid-sentence appears that the transcript never had, or a declared or capitalized name is not kept exactly. |
| `negations`        | The count of negations (not, n't, never, no, nobody, nothing, without...) differs. The "no" of "no, sorry" does not count. |
| `point_of_view`    | The transcript's "I" or "we" forms disappear, or new ones appear.          |
| `fillers_removed`  | "uh", "um" or similar are left.                                            |
| `must_include`, `must_not_include`, `unfinished_kept` | What the case declares is not respected. |

Signals, never a verdict: content-word recall (share of the transcript's content words still in
the edit) and the lists of missing and new content words. Rewording and irregular verbs move
them, especially at Medium and Maximum, so they are listed for a human to read.

Known blind spots: a lone "one" is not counted as a number (it is usually a pronoun), so dropping
"one year" is missed; synonyms that change meaning slightly pass; a negation moved to another
clause passes if the count is the same; the checks are written for English only.

## LLM judge (optional)

`--judge openai|anthropic` asks a model whether each edit kept the meaning, with its own
versioned prompt (`fidelity_eval/judge_prompt.v1.md`, which is not one of the editing prompts).
It answers in JSON with additions, omissions and meaning changes; an unreadable answer or a failed
call is reported, not fatal. Its verdicts are a second opinion, not ground truth: prefer a judge
from a different provider than the editor, and read what it flags. `--judge fake` exercises the
code path with placeholder verdicts and no model call.

## Report

The report starts with the warnings above (the fake one only when the editor is the fake), then:
the run (date, provider and model, prompt versions, case file and hash, judge); a summary per
prompt version and level (edits passing every check, failures per check, mean recall, judge
verdicts); results by category; where the prompt versions differ; every failing edit with its
transcript, edit and reasons; and the word signals.

## Code

`backend/fidelity_eval/`: `cases.py` (loading and validation), `numbers.py`, `checks.py`,
`judge.py`, `runner.py`, `report.py`; entry point `backend/scripts/eval_fidelity.py`; tests in
`backend/tests/test_fidelity_eval.py` (fake editor and stand-in SDK clients only). It reuses the
server's provider registry, so it runs the editors exactly as the dictation session builds them.
It is a development tool: the Docker image does not include it.
