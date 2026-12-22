# Deployment and database

## Where it runs today

| Part     | Host   | Deploys                                                       |
| -------- | ------ | ------------------------------------------------------------- |
| Frontend | Vercel | on every push to `main` (root `frontend`, `VITE_API_URL` points at the backend) |
| Backend  | Render | the Docker image in `backend/`, on every push to `main` once CI passes |
| Database | none yet | the schema below is ready but the backend does not read or write it |

## Sign-in

Sign-in uses Supabase Auth and needs no database migration. Until it is configured the site works
for guests only, with the account options disabled.

1. In the Supabase project, *Authentication → URL Configuration*: set the site URL to the site's
   address, and add it to the redirect URLs (plus `http://localhost:5173/` for development).
2. *Authentication → Sign In / Providers → Email*: minimum password length 8. **Confirm email:** the
   built-in e-mail service only writes to members of the project's team, 2 messages an hour. Until a
   custom SMTP server is set up, anyone else can sign up only with confirmation off, and cannot
   recover a forgotten password.
3. *Project Settings → JWT Keys*: the project must sign with an asymmetric key (ES256 or RS256),
   not the legacy shared secret.
4. Backend: `SUPABASE_URL=https://<ref>.supabase.co`.
5. Site, then rebuild it: `VITE_SUPABASE_URL` (the same address) and `VITE_SUPABASE_PUBLISHABLE_KEY`
   (`sb_publishable_...`, public by design; never the secret key).

## Database (not used yet)

The schema lives in `supabase/migrations/` and CI applies it to a throwaway local database on every
push. Nothing in the backend reads or writes it yet; `SUPABASE_SECRET_KEY` can stay empty. To try the schema, there are two options:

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
  all access goes through the backend, which scopes every query to the signed-in person.
