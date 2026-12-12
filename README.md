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
> and OpenAI GPT-6 Luna (LLM), each with a selectable alternative and a no-cost fake. No login,
> documents or TTS yet.

Architecture and design decisions: [`docs/architecture.md`](docs/architecture.md). Dictation WebSocket protocol: [`docs/dictation-protocol.md`](docs/dictation-protocol.md).

Privacy: **audio is never stored.** It is processed in memory and discarded. The database stores
only text and metrics.

## Stack

| Part     | Technology                                                       | Planned deployment         |
| -------- | ---------------------------------------------------------------- | -------------------------- |
| Frontend | React 19 + Vite + TypeScript + Tailwind v4 (plain static site)   | Vercel                     |
| Backend  | FastAPI (Python 3.12) + WebSocket, managed with `uv`, in Docker  | Render                     |
| Database | Supabase (plain Postgres), schema only through CLI migrations    | Supabase                   |
| CI       | GitHub Actions: lint, tests, build, docker build and migrations  | (no deployment yet)        |

```
write-aloud/
├── frontend/              # React + Vite (builds to frontend/dist)
├── backend/
│   ├── app/
│   │   ├── api/           # HTTP and WebSocket routes
│   │   ├── core/          # config (pydantic-settings) and logging (structlog)
│   │   ├── domain/        # dictation session and its messages
│   │   └── services/      # asr/, llm/ (real providers + fakes), tts/ (interface only)
│   ├── prompts/en/        # prompts versioned per language (fr/ and pt/ later)
│   ├── tests/
│   └── Dockerfile
├── supabase/
│   ├── config.jsonc
│   └── migrations/
└── .github/workflows/ci.yml
```

## Running locally

Prerequisites: Node 24+, [uv](https://docs.astral.sh/uv/) and the
[Supabase CLI](https://supabase.com/docs/guides/local-development) (or `npx supabase`). Docker is
optional: it is only needed for a local Supabase stack and to test the backend image.

### 1. Database

Two options:

**a) Hosted development project (no Docker).** Create a Supabase project for development, link it
and apply the migrations:

```bash
npx supabase login                      # or set SUPABASE_ACCESS_TOKEN
npx supabase link --project-ref <ref>
npx supabase db push --remote           # applies supabase/migrations/
```

Get the URL and a secret key (`sb_secret_...`) from *Project Settings → API Keys*.

**b) Local stack (needs Docker).**

```bash
npx supabase start          # starts Postgres + Studio in Docker and applies supabase/migrations/
npx supabase status         # shows the API URL and the secret key
```

To rebuild the local database from scratch: `npx supabase db reset`.
New migration: `npx supabase migration new <name>`. Never change the schema through the dashboard.

### 2. Backend

```bash
cd backend
cp .env.example .env        # fill in SUPABASE_URL / SUPABASE_SECRET_KEY
uv sync
uv run uvicorn app.main:app --reload        # http://localhost:8000/health
```

- `GET /health`: `{"status": "ok", "version": "..."}`
- `WS /ws/dictation`: live dictation, see [`docs/dictation-protocol.md`](docs/dictation-protocol.md).
  With the default `ASR_ENABLED=fake` and `LLM_ENABLED=fake` it runs without API keys.
- `POST /edit`: edit a transcript again at another level, without audio (the writing screen's
  versions); see the protocol's section 10.
- Interactive docs: http://localhost:8000/docs

```bash
uv run pytest                               # tests
uv run python scripts/try_edit.py           # the LLM editor on sample transcripts, all 3 levels
uv run ruff check . && uv run ruff format --check .   # lint
uv run ruff format .                        # format
```

Using the Docker image (same as on Render / Cloud Run):

```bash
docker build -t writealoud-backend ./backend
docker run --rm -p 8000:8000 --env-file backend/.env writealoud-backend
docker run --rm -e PORT=9000 -p 9000:9000 writealoud-backend   # honors PORT
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local  # VITE_API_URL=http://localhost:8000
npm install
npm run dev                 # http://localhost:5173
```

The Settings screen shows whether the backend answered `/health`.

```bash
npm run lint                # eslint
npm run format              # prettier --write
npm run build               # outputs frontend/dist
```

### Environment variables

**Backend** (`backend/.env.example`):

| Variable               | Purpose                                                         |
| ---------------------- | --------------------------------------------------------------- |
| `CORS_ORIGINS`         | Allowed origins, comma-separated                                |
| `SUPABASE_URL`         | Supabase project URL                                            |
| `SUPABASE_SECRET_KEY`  | Secret key `sb_secret_...` (backend only, never the frontend)   |
| `ASR_ENABLED`          | Speech recognition providers that may be used, comma-separated; the first is the default: `elevenlabs`, `assemblyai`, `fake` (default; no API calls) |
| `ELEVENLABS_API_KEY`   | ElevenLabs key (Speech to Text permission), for `elevenlabs`    |
| `ELEVENLABS_ASR_MODEL` | `scribe_v3_live` (default) or `scribe_v2_realtime`              |
| `ASSEMBLYAI_API_KEY`   | AssemblyAI key, for `assemblyai`                                |
| `LLM_ENABLED`          | Text editing providers that may be used, comma-separated; the first is the default: `openai` (GPT-6 Luna), `anthropic` (Claude Haiku 5.5), `fake` (default; no API calls) |
| `OPENAI_API_KEY`       | OpenAI key, for `openai`                                        |
| `ANTHROPIC_API_KEY`    | Anthropic key, for `anthropic`                                  |
| `OPENAI_LLM_MODEL`, `ANTHROPIC_LLM_MODEL` | Model ids: `gpt-6-luna`, `claude-haiku-5-5` (defaults) |
| `LLM_PROMPT_VERSION`   | Prompt version in `backend/prompts/<language>/level-N.<version>.md` (default `v2`) |
| `OPENAI_REASONING_EFFORT` | OpenAI reasoning effort for Minimal,Medium,Maximum (default `none,none,low`) |
| `LOG_FORMAT`           | `json` (default, production) or `console`                       |
| `LOG_LEVEL`            | `INFO`, `DEBUG`...                                              |
| `PORT`                 | HTTP port (Render and Cloud Run set it automatically)           |

**Frontend** (`frontend/.env.example`): `VITE_API_URL`, embedded at build time.

## Moving to another provider

The stack avoids features exclusive to any provider. The target path is **Google Cloud**, but the
steps apply anywhere.

### Frontend: Vercel → Cloud Storage + CDN / Firebase Hosting / any static host

The frontend is a **plain static site** (no serverless functions, middleware or `vercel.json`).

1. `cd frontend && VITE_API_URL=https://<new-backend> npm run build`
2. Publish `frontend/dist/` on the new host:
   - **Firebase Hosting:** `firebase init hosting` (public = `frontend/dist`, SPA rewrite to `/index.html`) and `firebase deploy`.
   - **Cloud Storage + Cloud CDN:** `gcloud storage cp -r frontend/dist/* gs://<bucket>`, with
     `index.html` as both main and error page (SPA fallback).
3. Switch DNS and add the new domain to the backend's `CORS_ORIGINS`.

### Backend: Render → Cloud Run

The image is a regular container listening on `$PORT`, which is exactly Cloud Run's contract.

1. Build and push the image to Artifact Registry:
   ```bash
   gcloud artifacts repositories create writealoud --repository-format=docker --location=northamerica-northeast1
   gcloud builds submit ./backend --tag northamerica-northeast1-docker.pkg.dev/<PROJECT>/writealoud/backend
   ```
2. Store the secrets in Secret Manager (`SUPABASE_SECRET_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`).
3. Deploy:
   ```bash
   gcloud run deploy writealoud-backend \
     --image northamerica-northeast1-docker.pkg.dev/<PROJECT>/writealoud/backend \
     --region northamerica-northeast1 --allow-unauthenticated \
     --set-env-vars CORS_ORIGINS=https://<frontend>,SUPABASE_URL=https://<ref>.supabase.co \
     --set-secrets SUPABASE_SECRET_KEY=supabase-secret-key:latest,OPENAI_API_KEY=openai-key:latest,ANTHROPIC_API_KEY=anthropic-key:latest \
     --timeout 3600 --session-affinity
   ```
   `--timeout 3600` and `--session-affinity` matter for the long-lived dictation WebSocket connections.
4. Update the frontend's `VITE_API_URL` and rebuild.

`northamerica-northeast1` (Montreal) keeps the data in Canada.

### Database: Supabase → Cloud SQL (or any Postgres)

The schema is plain Postgres: no Edge Functions, no Storage, no policies tied to `auth.uid()`,
no reference to `auth.users`.

1. Create the target Postgres (e.g. Cloud SQL for PostgreSQL 17 in `northamerica-northeast1`).
2. Apply the schema by running the files in `supabase/migrations/` in order
   (`psql "$DATABASE_URL" -f supabase/migrations/<file>.sql`), or dump directly:
   ```bash
   pg_dump --no-owner --no-privileges --schema=public "$SUPABASE_DB_URL" > dump.sql
   psql "$NEW_DATABASE_URL" -f dump.sql
   ```
3. Point the backend at the new database. The backend does not persist anything yet; the planned
   data layer talks to Postgres directly through `DATABASE_URL` (asyncpg, see `docs/architecture.md`),
   so the move needs no provider-specific code.
4. The `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` statements are harmless outside Supabase: with no
   policies, the table owner keeps full access.

## Schema decisions

- **No audio:** no column or bucket for audio.
- **No version history:** `documents` keeps only the current state (`raw_transcript`, `ai_text`,
  `edited_text`).
- **RLS:** enabled with **no policies**, so Supabase's public API (anon key) cannot access anything;
  all access goes through the backend with the secret key. Login-based policies will come in a
  future migration, once the authentication model is decided.
