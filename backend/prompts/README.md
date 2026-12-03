# Prompts

Prompts for the LLM editor, **versioned per language**:

```
prompts/
  en/   # English (now)
  fr/   # French (later)
  pt/   # Portuguese (later)
```

Planned conventions:

- One file per intervention level, e.g. `en/level-1.v1.md`, `en/level-2.v1.md`, `en/level-3.v1.md`.
- Never edit a prompt that has been used in real sessions: create a new version (`v2`) so that
  `segments.prompt_version` keeps pointing to the exact text that produced each segment.
- Invariant at every level: **never change the meaning** of what the person said.
