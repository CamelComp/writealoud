# Prompts

Prompts for the LLM editor, **versioned per language**:

```
prompts/
  en/   # English
  fr/   # French
  pt/   # Portuguese
```

Conventions:

- One file per intervention level: `en/level-1.v2.md` (minimal), `en/level-2.v2.md` (medium),
  `en/level-3.v2.md` (maximum). The file is the whole system prompt; the transcript goes in the
  user message inside `<transcript>` tags. `LLM_PROMPT_VERSION` picks the version (default `v2`).
- Versions: `v1` (07/12/2026, first test run only) and `v2` (07/12/2026), which makes the rules
  on the speaker's point of view and on unfinished sentences stronger after `v1` broke them at the
  Medium and Maximum levels.
- French and Portuguese start at `v2`, so one `LLM_PROMPT_VERSION` works for the three languages.
  They hold the same rules as the English `v2`, written in their own language, with two
  differences: they do not assume the writer is a learner of the language, and they have no
  example edits yet. They have not been evaluated with a real model.
- Every file of a version repeats the shared rules, so each one is the exact text that was sent.
- Never edit a prompt that has been used in real sessions: create a new version (`v2`) so that
  `segments.prompt_version` keeps pointing to the exact text that produced each segment.
- Invariant at every level: **never change the meaning** of what the person said: nothing added,
  nothing said only once dropped, the speaker's point of view kept.
- Examples inside a prompt must not come from the test transcripts (`scripts/samples/`), or the
  test stops measuring anything. `tests/test_llm_adapters.py` checks this.
- Try a prompt without recording: `uv run python scripts/try_edit.py` (see the script).
- Compare prompt versions on fidelity: `uv run python scripts/eval_fidelity.py --llm openai --prompt v1 v2`
  ([`docs/fidelity-eval.md`](../../docs/fidelity-eval.md)). Its cases must not quote the prompts
  either; `tests/test_fidelity_eval.py` checks this.
