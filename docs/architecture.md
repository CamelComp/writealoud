# WriteAloud architecture

This document describes how WriteAloud is put together and why. It is the reference for anyone
adding code: if a change does not fit the structure below, update this document in the same PR.

Status: **foundation in place; dictation flow running end to end; accounts and saved
documents, both optional.** Sections marked *(planned)*
describe the agreed target, not existing code.

## 1. System overview

```
┌──────────────────────┐   HTTPS (REST)    ┌──────────────────────────┐   HTTPS / WSS   ┌──────────────────┐
│  Browser             │ ────────────────▶ │  Backend (FastAPI)       │ ──────────────▶ │  AI providers    │
│  React SPA           │   WSS (dictation) │  Docker container        │                 │  ASR · LLM · TTS │
│  - mic capture       │ ◀───────────────▶ │  - holds every API key   │ ◀────────────── │  (external APIs) │
│  - split view        │                   │  - dictation sessions    │                 └──────────────────┘
└──────────────────────┘                   │  - auth check            │
                                           └────────────┬─────────────┘
                                                        │ Postgres protocol (DATABASE_URL)
                                                        ▼
                                           ┌──────────────────────────┐
                                           │  Postgres (Supabase)     │
                                           │  text + metrics only     │
                                           └──────────────────────────┘
```

Ground rules:

1. **The browser talks only to the backend**, and to Supabase Auth to sign in. It never calls the database or an AI provider, and
   never sees a secret. Supabase's public API (anon key) has no access: RLS is on with no policies.
2. **Audio is never stored.** It flows browser → backend → ASR provider in memory and is dropped.
   Only text and metrics reach the database.
3. **Meaning is never changed.** At every intervention level the LLM may fix form, never content.
   This is enforced in the prompts and checked by the fidelity evaluation
   (`docs/fidelity-eval.md`), not left to chance.
4. **Portable by construction.** Static frontend, backend in a plain Docker image listening on
   `$PORT`, plain Postgres with migrations in the repo. No provider-exclusive features (no Vercel
   functions, no Supabase Edge Functions or Storage). Moving to Google Cloud or a university server
   is a deployment change, not a rewrite.
5. **Providers are swappable.** Code depends on interfaces (`Protocol`), never on a vendor SDK
   directly. Choosing or changing the ASR, LLM or TTS provider touches one adapter file.

## 2. Backend

### 2.1 Layers

```
api/            HTTP routes and the WebSocket endpoint. Thin: parse input, check auth,
                call the domain, serialize output. No provider or SQL calls here.
   │
   ▼
domain/         Application logic: the dictation session, edit triggers, intervention-level
                rules, document operations. Depends only on the interfaces below.
   │
   ├──────────────────────────────┐
   ▼                              ▼
services/       Adapters for     repositories/   Database access (one module per
external providers:              aggregate: documents, segments, events, profiles).
asr/ llm/ tts/ — each with       Plain SQL / SQLAlchemy Core over asyncpg.
base.py (Protocol) + one file
per provider.
   │
core/           Cross-cutting: settings, logging, database pool, auth dependency.
```

Dependencies point downward only. `domain/` never imports FastAPI, a vendor SDK or the database
driver; it receives the interfaces it needs, which keeps it testable with fakes.

### 2.2 Folder layout

```
backend/app/
├── main.py                  # app factory: CORS, logging, routers, lifespan (DB pool)
├── core/
│   ├── config.py            # pydantic-settings, env vars only
│   ├── logging.py           # structlog
│   ├── db.py                # asyncpg pool from DATABASE_URL, connected on first use
│   └── auth.py              # Supabase token → current user, or a guest
├── api/
│   ├── health.py
│   ├── dictation.py         # WS /ws/dictation
│   ├── documents.py         # REST: list/create/open/rename/delete, save the screen's state
│   ├── export.py            # POST /export/docx (the text on screen as a Word file)
│   ├── events.py            # POST /events, and recording the server's own usage events
│   ├── me.py                # GET /me: the caller's role and permissions
│   ├── access.py            # dependencies: research team, administrator, one permission
│   ├── invites.py           # following an invitation to the team, for anyone with an account
│   ├── groups.py            # a participant's own study group: seeing it, joining with a code
│   └── staff/               # REST: the research team's routes, one file per tab
├── domain/
│   ├── dictation_messages.py  # protocol messages (Pydantic)
│   ├── dictation_session.py
│   ├── edit_trigger.py      # (only if the edit trigger outgrows DictationSession)
│   ├── documents.py         # DocumentStore: every operation scoped to the caller
│   ├── roles.py             # roles and what each may do (the only place that decides it)
│   ├── profiles.py          # ProfileStore: a person's role
│   ├── team.py              # TeamStore: members, roles, invitations (team_types.py)
│   ├── text_compare.py      # what changed between two texts (docs/analysis-measures.md)
│   ├── study.py             # StudyStore: what the team reads about participants (study_types.py)
│   ├── overview.py          # OverviewStore: the study at a glance (overview_types.py)
│   ├── groups.py            # GroupStore: study groups and who was in them, when (group_types.py)
│   ├── exports.py           # the study as CSV files (docs/data-dictionary.md); csv_format.py writes them
│   ├── events.py            # the catalog of usage events, and writing them (docs/usage-events.md)
│   ├── access_log.py        # who on the team did what (access_log_types.py)
│   ├── usage.py, prices.py  # what the paid services were used for (usage_types.py)
│   ├── document_types.py    # its dataclasses (shared with the repository)
│   └── docx.py              # minimal .docx writer, standard library only
├── repositories/
│   ├── documents.py         # documents, segments, segment_texts
│   ├── profiles.py          # roles
│   ├── team.py              # invitations, role changes
│   ├── study.py             # participants, their documents, the trash
│   ├── overview.py, measures.py # the overview's numbers; the word counts it keeps
│   ├── exports.py           # rows of the CSV files, a batch at a time
│   ├── groups.py
│   ├── access_log.py
│   ├── usage.py
│   └── events.py
└── services/
    ├── factory.py           # builds the adapters from ASR_ENABLED / LLM_ENABLED
    ├── asr/   base.py  + fake.py + <provider>.py
    ├── llm/   base.py  + fake.py + <provider>.py
    └── tts/   base.py  + <provider>.py      # only if TTS is server-side
backend/prompts/<language>/level-N.vX.md     # versioned prompts, never edited once used
backend/fidelity_eval/                       # fidelity evaluation (dev tool, see docs/fidelity-eval.md)
```

### 2.3 Database access

The backend connects **directly to Postgres** through `DATABASE_URL` (asyncpg, optionally with
SQLAlchemy Core for query building). It does not use `supabase-py` or PostgREST.

Why: only the backend touches the database, so Supabase's REST layer adds nothing; a plain
Postgres connection works unchanged on Cloud SQL or any other Postgres. Supabase remains the
hosting for now, plus its CLI for migrations.

- All SQL lives in `repositories/`. Nothing else builds queries.
- Schema changes only through `supabase/migrations/` (never through the dashboard).
- Use the Supabase **session pooler** connection string for the long-running backend.
- `SUPABASE_URL` is used only to check sign-in tokens (2.5). `SUPABASE_SECRET_KEY` is not used.

### 2.4 Dictation session

One `DictationSession` per WebSocket connection. It owns the live state of a dictation and
coordinates the providers:

```
 client                      DictationSession                         providers / DB
 ──────                      ────────────────                         ──────────────
 start {doc, level,  ──▶  load document context
        style, lang}      open ASR stream                      ──▶  ASR (streaming)
 audio chunks (PCM)  ──▶  forward audio                        ──▶  ASR
                     ◀──  transcript.partial / .final          ◀──  ASR results
                          on trigger (pause, sentence end):
                            build EditRequest(new text + context)
                            cancel any in-flight edit
                                                               ──▶  LLM
                     ◀──  edit {segment id, new text}          ◀──  LLM result
                          persist segment + metrics            ──▶  repositories
 stop                ──▶  final edit pass, close ASR, persist
                     ◀──  done
```

- The **trigger policy**, v1: re-edit the whole session text after every ASR final;
  an edit already running finishes and one more follows with the newest text. It lives in
  `DictationSession` while it is this simple; a module of its own (`edit_trigger.py`) if it grows.
- **LLM**: OpenAI GPT-6 Luna is the default, with reasoning off for Minimal and
  Medium and `low` for Maximum (`OPENAI_REASONING_EFFORT`): without reasoning, Maximum broke the
  rules on the speaker's "we" and on the unfinished last sentence. Claude Haiku 5.5 with thinking
  off is the alternative, selectable on the test screen like the ASR. Prompts are versioned files,
  one per language (`en`, `fr`, `pt`) and level (`backend/prompts/<language>/level-N.v2.md`).
- **Language**: what the person speaks has nothing to do with the language of the site. With
  `language: "auto"` the ASR reports the language of each final and the session edits, and saves,
  in the one most of the recording is in (`core/languages.py`).
- **Incremental editing**: the LLM gets the already edited text as context and returns
  only the part to update. Stale requests are cancelled when a newer one starts.
- Every provider call records model name, prompt version and latency on the segment, for the
  research and for cost monitoring.
- Errors from a provider are reported to the client as `error` messages; the session survives
  transient failures (retry, fallback model).

The message format is specified in `docs/dictation-protocol.md`.

### 2.5 Authentication

**Supabase Auth, email and password; anyone can create an account.** Signing in is optional: a
guest can use the whole writing screen, and nothing is saved.

- The browser signs up and signs in directly with Supabase (`@supabase/auth-js`), which keeps and
  renews the session. The site never waits for Supabase to open, and works for guests if it is down.
- The backend checks the access token in one place (`core/auth.py`): signature against the
  project's public keys (ES256 or RS256, cached for 10 minutes), issuer, audience and expiry. It
  needs no secret. The token goes in `Authorization: Bearer`, or in `start` on the WebSocket.
- No token = guest. An invalid token = `401` / `unauthorized`, never a silent guest. The site then
  ends the session, keeps the text on screen and asks the person to sign in again.
- Signing out, or another person signing in, clears the text on screen.
- Without `SUPABASE_URL` (backend) tokens are ignored; without `VITE_SUPABASE_*` (site) the account
  options are disabled.

The `profiles` row is created with the person's first document or role, under their Supabase user id and
with no e-mail; everyone starts as a `participant`. Repositories always filter by the user id passed
in: RLS has no policies, so **the backend is the only access-control layer**. Another sign-in
provider is another `TokenVerifier` and another client in `features/auth/`.

**Roles.** There is one way in for everyone; the role in `profiles.role` makes the difference:
`participant` (everyone who signs up), `researcher`, `admin` and `developer`.

- **What a role may do** is one table, `domain/roles.py`. Routes and screens ask for a permission,
  never for a role. The split between researcher and administrator is a proposal to be validated.
- **A developer** runs the site: they may do all an administrator may, and their texts are not study
  data, but the services they use still count in Costs. They join by
  invitation, and only another developer may remove them on the Team page; anything else about that
  role takes `scripts/set_role.py` (`PATCH` and `DELETE /staff/team/{id}` answer 409
  `role_set_by_hand`).
- **Every request reads the role from the database** (`api/access.py`: `CurrentStaff`,
  `CurrentAdmin`, `requires(permission)`), never from the browser, the token or its
  `user_metadata`, which people can edit. Losing a role takes effect on the next request.
- Staff routes live under `/staff`: 401 without an account, 403 without the permission, 404
  `staff_off` on a server without accounts. `tests/test_route_access_db.py` goes through every route
  of the app and fails for a new one nobody classified, and for a staff route without the check.
- **Examples.** An invented study (`scripts/seed_demo.py`) lives in the same tables, apart from the real
  one: its participants have the role `demo_participant`, which nobody signs in with, and its groups and
  service use are marked `demo`. The routes that read the study take `examples=true` and then answer
  with the invented one alone; only a developer may ask (`see_examples`), anyone else gets 403.
  The routes that write do not know it, so it cannot be changed from the site, and reading it is not
  logged. On the site a developer starts from the examples, with a note on every tab that has them and
  a button for the real study (`features/staff/examples.ts`); the view of a researcher has neither.
  The costs are the exception: the site makes them in the browser (`features/staff/costs/example.ts`),
  always up to today, and does not ask the server.
- **The example team.** The Team tab has an invented team too, but this one can be changed:
  it lives only in the developer's browser (`features/staff/team/practice.ts`, `localStorage`), never
  reaches the server, and starts again each day. Its invitation links open the real invitation screen.
- `GET /me` tells the site the role and permissions, to decide what to show. Asking creates no
  profile. Without sign-in or a database nobody has a role, and anyone may choose the test services.
- **Choosing the ASR or LLM** is for the team: `asr` and `llm` from anyone else are refused, in
  `start` and in `POST /edit`. The site has no place for it with accounts, for now: everyone gets the
  defaults, and a choice left in a browser is not sent. Without accounts it is in the profile panel.
- **The staff area** (`#/staff`, `features/staff/`) is a separate file, loaded only for the team and
  behind an error boundary, so a problem there never reaches the writing screen. `AccessProvider`
  asks `GET /me`; until it answers, or if it fails, the person counts as a participant. Its tabs are
  in the header; `tabs.ts` says which there are, their parts and who sees each. Tab, part, open item
  and filters live in the address (`address.ts`): codes, ids and dates, never text. Its texts
  are in `features/staff/messages/`.
- **The home page** (`#/`) is the staff area for the team and the writing screen for everyone else
  (`useStaffHome.ts`). While `GET /me` is on its way the browser goes by what it remembers of
  the last person; someone it does not know waits for the answer, for 10 seconds at most, so the team
  never sees the writing screen first.
- **Views.** The team's own view is the staff area alone. In the profile panel they may look at the
  site as each profile below theirs (`views` in `GET /me`, from `views_of` in `domain/roles.py`): a
  researcher as a user, an administrator or developer as a researcher too. Writing is in the view of
  a user, with their own texts. A view changes only what the site shows: the server knows nothing of
  it, and permissions stay those of the account. It lasts in the tab until signing out (`view.ts`).
- The team knows a participant by `profiles.participant_code`, a random code that never changes.
- **Invitations** (`domain/team.py`). An administrator makes a link with a role, a name and a
  validity (7 days by default, at most 30) and sends it themselves: the app sends no e-mail. It works
  once. The secret is after the `#` of the link and in the body of `POST /invites/check` and
  `/invites/accept`, never in an address a server sees; the database keeps its SHA-256. The site takes
  it out of the address and keeps it in `sessionStorage`, so it survives signing up and confirming the
  e-mail in the same tab. Accepting always asks first, because the person stops counting as a
  participant; someone who already has texts is warned that they leave the study's data.
- **There is always someone who can manage the team**, an administrator or a developer. Everything that changes a role takes the same advisory lock
  and then counts, so two of them cannot remove each other at the same time. Removing someone
  makes them a participant again, with their documents, and cancels the invitations they made.
- **Access log.** `access_log` only accepts inserts (a trigger refuses the rest): who, what, about
  which participant or document, and when, never content. `repositories/access_log.append` runs in the
  transaction of the action itself: if it cannot be logged, it does not happen. Names are copied, so
  an entry still reads the same after someone leaves. No page shows it;
  `GET /staff/access-log` gives it to administrators and developers.
- **Last sign-in.** The Team list reads `last_sign_in_at` from Supabase Auth's `auth.users`, the only
  thing read from there. Without that table, or the right to read it, it stays empty. Coming back with a
  session still open is not a sign-in.
- An administrator sees the ids of the team's own members, to change their roles. No answer has the id
  of a participant.

### 2.6 Documents

For people with an account, on a server with both `SUPABASE_URL` and `DATABASE_URL`; otherwise the
routes answer 404 `documents_off`. A document is a list of segments, one per recording, each with
its transcript and one edited text per level (`segment_texts`). A guest's text stays in the page and
is saved as a new document when they sign in.

Two writers, one rule each:

- **The dictation session** appends its segment when the recording stops (protocol §6), with the
  metrics only the server knows. The client chooses the segment's id (`start.segment_id`).
- **The writing screen** saves its whole state with `PUT /documents/{id}/content` after every
  change: a generated version, Undo, Clear, and any recording the dictation could not save. The
  server makes the document hold exactly those segments, in that order: missing ones are deleted,
  unknown ones inserted, known ones keep their transcript and metrics and get their texts replaced.
  A segment id that belongs to another document is refused (`segment_conflict`).

Both lock the document row and move `revision` on. A save names the revision it was based on; a
stale one gets 409 `revision_conflict`. The screen then reads the document: if the server has
nothing the screen lacks (typically its own recording whose `done` was lost), it saves again on the
new revision; otherwise it stops saving and says so. Saves wait while a recording runs and never
overlap. A failed save keeps the text on screen and is retried (2, 5, 15, then every 30 s).

- **The database is never needed to dictate.** Nothing connects at startup, and the site works for
  guests if it is down. A signed-in person can still record; the screen says the text is not saved
  and keeps trying (503 `database_unavailable`).
- **Empty documents.** A document is created when its first recording starts, so the server can
  store the metrics. Until it has text or a title it is not listed or counted, and it is erased
  after a day.
- **Limit:** 100 documents per account (409 `document_limit`).
- **Trash.** Deleting sets `deleted_at`: the document is gone for its owner at once, an
  administrator can recover it for 30 days (`docs/deployment.md`), and then the backend erases it
  (at startup and once a day). Undo and Clear are not covered: what they remove is erased on save.
- Undo history lives in the page: after a reload the document is as it was saved, without Undo.
- Export: copy and `.txt` in the browser; `.docx` from `POST /export/docx`, for guests too.

### 2.7 The study: what the team reads

`api/staff/study.py`, `domain/study.py` and `repositories/study.py`; on the site, the tabs
Participants and Documents, which holds the trash (`features/staff/study/`).

- **What counts.** Recordings of people whose role is `participant` now, in documents that are not in
  the trash. One SQL fragment, `RECORDINGS`, says it for every query, so the same filters give the
  same numbers everywhere. Someone who joins the team leaves the study at once, and comes back if
  removed.
- **Filters**: participant (a code or part of it), period, group, and a level the document has a version at.
  A document is in a period when something was recorded in it, and counts only show those recordings.
  The site sends the period as instants, from whole days in the time zone chosen in
  the profile panel (`app/timeZone.ts`): Canada (Toronto) unless the person picks Brazil (Brasília).
- **Lists show titles, never text.** Reading a text is opening its document, which is read-only and
  goes into the access log. Seeing a list is not logged.
- A document's page shows each version whole, as it is now: what was said, each level (`segment_texts`)
  and `documents.edited_text` when there is one. `segments.ai_text`, what the AI gave when the
  recording ended, is shown apart when it is no longer the text at that level; the models and prompt
  on the recording belong to it.
- **What changed** between two versions is counted by `domain/text_compare.py`, a pure module, word by
  word; `docs/analysis-measures.md` defines each number. It runs in a thread, so a long text does not
  hold the server.
- **Overview**: totals, use per day, levels, words kept, editing time and how recordings ended, on the same
  recordings and filters as the lists. Counting words is slow (about 1 ms a text), so the counts are kept in
  `text_measures`: a cache of numbers, never text. A request counts for at most 1.5 seconds and
  says how many texts are left; the page asks again.
- **Export** (`export_data`): four CSV files, with the same filters. Rows are read in batches, each a short query
  that starts after the last row of the one before, so neither the 512 MB of the server nor its five
  connections are held by a slow download. The answer has begun when an error can come, so a broken file
  says so twice: the connection is cut, and its last line is `THIS FILE IS INCOMPLETE`. The page saves neither.
  Texts are left out unless asked for.
- **Groups** (`manage_groups`, `domain/groups.py`): a class, a pilot, a condition. A participant joins with a short
  code, in the profile panel, after reading the group's name; the team can also add and remove people by
  participant code, which goes into the access log. A group only sorts: neither it nor its code opens anything.
  - Someone is in one group at most. `group_stays` keeps when each stay began and ended, and `RECORDINGS` finds
    the group **at the moment of the recording**. So the filter, the comparison and the files agree, and moving
    someone does not change the past.
  - A code that is wrong, old or closed gets the same answer. After 10 of those in an hour, a person's codes are
    all refused, right ones included.
- **Trash**, for administrators: participants' deleted documents, with their titles but no text, and the
  days left. Recovering works even over the limit of documents per account, and is logged.
- Lists come in pages of 50, sorted by the server.

### 2.8 Use and cost of the services

`domain/usage.py` wraps the text editor and the speech recognition of each request (`Meter`), with the same
interfaces, so neither the session nor `POST /edit` knows it is measured. Each edit and each recognition
session leaves a row in `service_usage`: service, model, what it was for, how it ended, audio, tokens, time.
Never text, never audio.

- **Guests count too**, without an owner: they spend the same credits.
- During a recording the text is edited many times, and an edit that is cancelled halfway may be charged. Its
  tokens do not come back, so its cost is unknown, and the page says how many are like that.
- **Prices** come from `USAGE_PRICES` (`domain/prices.py`), empty by default, and are never written in the code. The
  price used is kept in the row: a new table does not change the past. A table that cannot be read stops
  nothing; the page and the log say so.
- Rows are written on the side (`core/background.py`, like the events): a failure is only logged.
- It only measures. There is no limit here.
- The page has one line for each provider and model (`features/staff/costs/services.ts`), from the use and from
  `GET /asr/providers` and `GET /llm/providers`, so a provider that is off or was never used is there with zeros.
  Speech use is kept as `provider/model`, those lists have the model alone. An older model of the same provider
  has its own line, and a fake is listed only if it was used.
- What each service gives for free is written in the site (`features/staff/costs/allowance.ts`, with its sources and
  the day they were read). The page shows how much of it is used, but never takes it off the cost: whether an
  account still has it only its owner knows.

## 3. Frontend

### 3.1 Principles

- Plain static SPA (Vite build). No server rendering, no host-specific features.
- **Organized by feature**, not by file type. A feature folder holds its components, hooks and
  API calls; shared code goes to `shared/`.
- Server data through TanStack Query; local UI state with React state. No global store unless a
  real need appears.
- Accessible by default: keyboard-operable recording, labels for screen readers,
  mobile layout.

### 3.2 Folder layout *(planned)*

```
frontend/src/
├── main.tsx                     # providers: router, query client
├── app/
│   ├── routes.tsx               # React Router routes
│   └── layout/                  # app shell
├── features/
│   ├── dictation/               # writing screen: split view, record button, level/style pickers
│   │   ├── audio/               # mic capture: AudioWorklet → PCM 16 kHz chunks
│   │   ├── useDictationSocket.ts
│   │   └── ...
│   ├── documents/               # list, create, rename, export, manual edit, revert to AI text
│   ├── events/                  # usage events the browser sends
│   ├── groups/                  # the study group in the profile panel
│   ├── listen/                  # read-aloud: SpeechEngine interface, player, sentence units
│   ├── auth/                    # sign-in, session (consent screen planned)
│   └── staff/                   # the research team's area (#/staff), one tab per kind of work
└── shared/
    ├── api/                     # fetch client + types generated from the backend's OpenAPI
    ├── ui/                      # generic components
    └── config.ts                # VITE_API_URL
```

### 3.3 Audio capture

`getUserMedia` → `AudioWorklet` that downsamples to **PCM 16-bit, 16 kHz mono** and emits small
chunks (~100 ms) over the dictation WebSocket. Raw PCM avoids per-browser container differences
(Safari's MediaRecorder formats) and is what most streaming ASR APIs accept. ElevenLabs and
AssemblyAI take it as is.

### 3.4 Listening to the text (read-aloud)

The edited text is read aloud in the browser with the Web Speech API (`speechSynthesis`): no API
key, no cost, and nothing is sent to our server for this. The voice may still be an online one:
Chrome's "Google" voices send the text to Google. Voices for exactly `en-US` come first, and among
those the browser's default and then the ones on the device. Code in `features/listen/`:

- `speech.ts`: the `SpeechEngine` interface (`speak`, `cancel`, `supported`) and its browser
  implementation. A server-side voice (`backend/app/services/tts/`) can replace it later behind the
  same interface without touching the player or the screen.
- `sentences.ts`: splits the open version into sentences (`Intl.Segmenter`, with a regex
  fallback), keeping where each sits so the screen can highlight it; sentences over 240 characters
  are spoken in parts.
- `player.ts`: speaks one sentence at a time. The highlight follows the sentence being spoken, so it
  works with voices that never report their position (no `boundary` events). Pause and speed
  changes cancel the sentence and start it again from its beginning, because the native
  pause/resume is unreliable on some systems (Chrome on Android, some Linux voices). A voice that
  errors or does not start within 8 s shows an error instead of hanging.
- Rules: never while recording (starting a recording stops it, and Listen is disabled meanwhile);
  any change to the text on screen (another level, Undo, Clear, a new recording) stops it; the
  speed is saved in this browser. The screen's 1× is 0.85 of the voice's own speed (`NORMAL_RATE`),
  easier to follow in a second language, and the other speeds scale with it. The voice is the browser's, in the language
  each recording was spoken in (`en-US`, `fr-CA`, `pt-BR`, or another of that language); browsers without the API do not show Listen.

## 4. Contracts between frontend and backend

| Channel           | Source of truth                         | Client types                                   |
| ----------------- | --------------------------------------- | ---------------------------------------------- |
| REST              | FastAPI routes + Pydantic models        | generated with `openapi-typescript` from `/openapi.json` |
| Dictation (WS)    | `docs/dictation-protocol.md` + Pydantic models for each message | hand-written TS types mirroring the doc |

Generated types are committed; regenerate them whenever a REST model changes.

## 5. Data model

Defined in `supabase/migrations/`. In short:

- `profiles`: people with a document or a role; `id` = their Supabase user id, `role` =
  `participant` | `researcher` | `admin` | `developer`, or `demo_participant` for invented people,
  `participant_code` = the random code the team sees.
- `documents`: one text, made of its segments. `levels` lists the levels the person has a version
  of; `level` is the one on screen at the last save; `revision` grows on every change; `deleted_at`
  puts it in the trash. `raw_transcript` and `ai_text` (at `level`) are the segments' texts joined,
  kept for quick reading; `edited_text` is null until the first manual edit. No version history.
- `segments`: each recording, with what the ASR and the LLM produced at the level it was recorded
  at (`ai_text`, never rewritten), style, language, models, prompt version and latencies.
  `raw_transcript` keeps one ASR final per line (re-editing depends on it).
- `segment_texts`: the current edited text of each segment at each of its levels, one row per
  (segment, level), with the model and prompt that made it when known (`docs/usage-events.md`).
- `text_measures`: the word counts of each edited text, with the version of the calculation. It can be emptied
  at any moment.
- `profiles.staff_name`: what the team calls a member; null for participants.
- `staff_invites`: invitations to the team, with the hash of the secret.
- `access_log`: what the team did with people's data and roles. Insert only.
- `study_groups`, `group_stays`, `group_code_misses`: the groups, who was in each and when, and how many wrong codes
  each person tried in the last hour (never the codes).
- `service_usage`: each use of a paid service, with the price it was counted at. When a person is erased their
  rows stay, without them.
- `events`: what people with an account do, for the research, never text (`docs/usage-events.md`).

## 6. Deployment

| Part      | Development                            | Production                                |
| --------- | -------------------------------------- | ----------------------------------------- |
| Frontend  | local `npm run dev`                    | Vercel (static)                           |
| Backend   | local `uvicorn`                        | Render, Docker image, same region as the DB |
| Database and sign-in | the production project, for now | Supabase                              |

Development needs a database of its own before real participants join (`docs/deployment.md`).

CI (GitHub Actions) runs lint, the backend and frontend unit tests (pytest, Vitest), the browser
tests (Playwright, against the real backend with fake providers and Chrome's fake microphone), the
frontend build, the Docker build and applies every migration to a fresh database on each push.
Moving providers is described in the root README.

## 7. Open decisions that affect this document

| Topic                        | Task  | Affects                                  |
| ---------------------------- | ----- | ---------------------------------------- |
| Dictation WebSocket protocol | 22.5 (drafted in `docs/dictation-protocol.md`) | `api/dictation.py`, `useDictationSocket.ts` |
| When to re-edit (v1 decided: after every ASR final; revisit after real tests) | 26.5 | `domain/dictation_session.py` |
| TTS in browser or via API (v1: browser `speechSynthesis`, see 3.4) | 34 | `features/listen/speech.ts`, `services/tts/` (unused for now) |
