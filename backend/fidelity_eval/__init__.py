"""Fidelity evaluation: does the LLM editor keep the meaning of what the person said?

Runs the editor on synthetic second-language transcripts (`cases/`), applies automatic checks for
added and dropped content (`checks.py`), optionally asks an LLM judge (`judge.py`), and writes a
Markdown report comparing prompt versions (`report.py`). Entry point: `scripts/eval_fidelity.py`.
See `docs/fidelity-eval.md`.

The cases are synthetic and never contain participant text. Nothing here logs or stores what the
editor returns, except in the report file the person running the tool asks for.
"""
