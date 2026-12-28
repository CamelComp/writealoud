# WriteAloud

A **speech-to-writing** prototype for people writing in English as a second language.

The person dictates, an ASR transcribes live, and an LLM edits the text at **3 intervention levels**,
always **without changing the meaning**:

| Level | What the LLM may do                                 |
| ----- | --------------------------------------------------- |
| 1     | Minimal: removes fillers and self-corrections, fixes grammar and second-language errors, punctuates; keeps the person's sentences |
| 2     | Medium: also makes sentences read naturally; keeps the order of ideas |
| 3     | Maximum: free to reorganize and rewrite                |

No level adds information or drops anything the person said once (draft, to be validated
with the team).

> **Current state:** live dictation works end to end on a first draft of the writing screen
> (design context in [`PRODUCT.md`](PRODUCT.md)): ElevenLabs Scribe (ASR)
> and OpenAI GPT-6 Luna (LLM), each with a selectable alternative and a no-cost fake. The edited
> text can be listened to with the browser's own voice (Listen, in the dock). Signing in (Supabase
> Auth, email and password) is optional:
> with an account each text is a saved document (My documents); a guest's text stays in the page.

Architecture and design decisions: [`docs/architecture.md`](docs/architecture.md). Dictation WebSocket protocol: [`docs/dictation-protocol.md`](docs/dictation-protocol.md).

Checking that the editor keeps the meaning (synthetic cases, automatic checks, optional LLM
judge, Markdown report): [`docs/fidelity-eval.md`](docs/fidelity-eval.md).

What is recorded for the research: [`docs/usage-events.md`](docs/usage-events.md). What the research area's
numbers mean: [`docs/analysis-measures.md`](docs/analysis-measures.md); the columns of the CSV files:
[`docs/data-dictionary.md`](docs/data-dictionary.md).

Deployment, the database schema and how to move to another provider: [`docs/deployment.md`](docs/deployment.md).

Privacy: **audio is never stored.** It is processed in memory and discarded. The database
stores only text and metrics, and only for people with an account.

## Stack

| Part     | Technology                                                       | Runs on                    |
| -------- | ---------------------------------------------------------------- | -------------------------- |
| Frontend | React 19 + Vite + TypeScript + Tailwind v4 (plain static site)   | Vercel                     |
| Backend  | FastAPI (Python 3.12) + WebSocket, managed with `uv`, in Docker  | Render                     |
| Database | Postgres schema in `supabase/migrations/` (optional)             | Supabase                   |
| CI       | GitHub Actions: lint, unit and browser tests, build, docker build and migrations | on every push |

```
write-aloud/
├── frontend/              # React + Vite (builds to frontend/dist)
├── backend/
│   ├── app/
│   │   ├── api/           # HTTP and WebSocket routes
│   │   ├── core/          # config (pydantic-settings) and logging (structlog)
│   │   ├── domain/        # dictation session and its messages
│   │   └── services/      # asr/, llm/ (real providers + fakes), tts/ (interface only)
│   ├── prompts/           # prompts versioned per language (en/, fr/, pt/)
│   ├── fidelity_eval/     # fidelity evaluation of the LLM editor (dev tool, not in the image)
│   ├── tests/
│   └── Dockerfile
├── docs/                  # architecture, dictation protocol, deployment
├── supabase/              # database schema (migrations)
│   ├── config.jsonc
│   └── migrations/
└── .github/workflows/ci.yml
```

## Running locally

Prerequisites: Node 24+ and [uv](https://docs.astral.sh/uv/). With the default fake providers the
whole dictation flow runs without API keys, database or Docker.

### Backend

```bash
cd backend
cp .env.example .env        # works as is with the fake providers
uv sync
uv run uvicorn app.main:app --reload        # http://localhost:8000/health
```

- `GET /health`: `{"status": "ok", "version": "..."}`
- `WS /ws/dictation`: live dictation, see [`docs/dictation-protocol.md`](docs/dictation-protocol.md).
  With the default `ASR_ENABLED=fake` and `LLM_ENABLED=fake` it runs without API keys.
- `POST /edit`: edit a transcript again at another level, without audio (the writing screen's
  versions); see the protocol's section 10.
- `GET /me`: the caller's role, permissions and the views they may take. Making the first administrator:
  [`docs/deployment.md`](docs/deployment.md#roles-and-the-first-administrator).
- Interactive docs: http://localhost:8000/docs

```bash
uv run pytest                               # tests
# with the documents tests, on a Postgres database that is erased each time:
# TEST_DATABASE_URL=postgresql://user:password@localhost/writealoud_test uv run pytest
uv run python scripts/seed_demo.py          # the invented study that developers see (docs/deployment.md)
uv run python scripts/try_edit.py           # the LLM editor on sample transcripts, all 3 levels
uv run python scripts/eval_fidelity.py      # fidelity evaluation report (docs/fidelity-eval.md)
uv run ruff check . && uv run ruff format --check .   # lint
uv run ruff format .                        # format
```

Using the Docker image (the one deployed on Render):

```bash
docker build -t writealoud-backend ./backend
docker run --rm -p 8000:8000 --env-file backend/.env writealoud-backend
docker run --rm -e PORT=9000 -p 9000:9000 writealoud-backend   # honors PORT
```

### Frontend

```bash
cd frontend
cp .env.example .env.local  # VITE_API_URL=http://localhost:8000
npm install
npm run dev                 # http://localhost:5173
```

*Test services* shows whether the backend answered `/health`: in the research area (*Services*) for the team, or in
the profile panel on a site without accounts.

```bash
npm run lint                # eslint
npm run format              # prettier --write
npm run build               # outputs frontend/dist
npm test                    # unit tests (Vitest), *.test.ts(x) next to the code
npm run e2e                 # browser tests (Playwright), see below
```

`npm run e2e` builds the site, starts it and the backend (with the `fake` providers and no
database), and runs `frontend/e2e/` on a desktop and a phone viewport. It needs `uv` for the
backend and uses the Google Chrome installed on the machine, with Chrome's fake microphone; it
never downloads a browser. Set `CHROME_PATH` to use another Chrome or Chromium binary, and
`E2E_WEB_PORT` / `E2E_API_PORT` if 4173 or 8765 are taken. Already running servers on those ports
are reused outside CI. The fake ASR plays a fixed script whatever it hears, so these tests check
the flow, not transcription or editing quality.

### Environment variables

**Backend** (`backend/.env.example`):

| Variable               | Purpose                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `CORS_ORIGINS`         | Allowed origins, comma-separated                                |
| `SUPABASE_URL`         | Supabase project whose sign-in tokens are accepted. Empty: no sign-in, everyone is a guest |
| `DATABASE_URL`         | Postgres for saved documents. Empty: nothing is saved |
| `SUPABASE_SECRET_KEY`  | Supabase secret key (not used yet; backend only, never the frontend) |
| `ASR_ENABLED`          | Speech recognition providers that may be used, comma-separated; the first is the default: `elevenlabs`, `assemblyai`, `fake` (default; no API calls) |
| `ELEVENLABS_API_KEY`   | ElevenLabs key (Speech to Text permission), for `elevenlabs`    |
| `ELEVENLABS_ASR_MODEL` | `scribe_v3_live` (default) or `scribe_v2_realtime`              |
| `ASSEMBLYAI_API_KEY`   | AssemblyAI key, for `assemblyai`                                |
| `LLM_ENABLED`          | Text editing providers that may be used, comma-separated; the first is the default: `openai` (GPT-6 Luna), `anthropic` (Claude Haiku 5.5), `fake` (default; no API calls) |
| `OPENAI_API_KEY`       | OpenAI key, for `openai`                                        |
| `ANTHROPIC_API_KEY`    | Anthropic key, for `anthropic`                                  |
| `OPENAI_LLM_MODEL`, `ANTHROPIC_LLM_MODEL` | Model ids: `gpt-6-luna`, `claude-haiku-5-5` (defaults) |
| `LLM_PROMPT_VERSION`   | Prompt version in `backend/prompts/<language>/level-N.<version>.md` (default `v2`) |
| `USAGE_PRICES`         | What each model costs, as JSON, for the Costs page (default empty: use without cost; see `backend/.env.example`) |
| `OPENAI_REASONING_EFFORT` | OpenAI reasoning effort for Minimal,Medium,Maximum (default `none,none,low`) |
| `LOG_FORMAT`           | `json` (default, production) or `console`                       |
| `LOG_LEVEL`            | `INFO`, `DEBUG`...                                              |
| `PORT`                 | HTTP port (Render and Cloud Run set it automatically)           |

**Frontend** (`frontend/.env.example`), embedded at build time: `VITE_API_URL`; `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` turn sign-in on (see [`docs/deployment.md`](docs/deployment.md#sign-in)).
