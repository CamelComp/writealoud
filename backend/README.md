# WriteAloud backend

FastAPI + WebSocket. See the README at the repository root for full instructions.

```bash
uv sync
uv run uvicorn app.main:app --reload
uv run pytest
uv run ruff check . && uv run ruff format --check .
```
