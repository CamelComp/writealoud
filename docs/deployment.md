# Deployment and database

## Where it runs today

| Part     | Host   | Deploys                                                       |
| -------- | ------ | ------------------------------------------------------------- |
| Frontend | Vercel | on every push to `main` (root `frontend`, `VITE_API_URL` points at the backend) |
| Backend  | Render | the Docker image in `backend/`, on every push to `main` once CI passes |
| Database and sign-in | Supabase | migrations are applied by hand, before the merge (below) |

## Sign-in

Sign-in uses Supabase Auth and needs no database migration. Without it the site works for guests
only, with the account options disabled.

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
   (`sb_publishable_...`, public by design; never the secret key). On Vercel give both the type
   *Config*: it refuses to save a `VITE_` variable as a secret, because the browser can read it.

To turn sign-in off, remove these variables from the backend and the site, and deploy both again.
Accounts and data stay in Supabase.

## Database

Saved documents need Postgres and sign-in (above). Until `DATABASE_URL` is set nothing is saved and
the rest works; a merge never requires a database.

1. Create the database (a Supabase project, or any Postgres 15+).
2. Apply every file in `supabase/migrations/`, in order: `npx supabase link --project-ref <ref>` and
   `npx supabase db push`, or `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>` for each.
3. Backend: `DATABASE_URL`, as a secret. On Supabase use the **session pooler** string (port 5432).

4. Optional: `USAGE_PRICES`, what each model costs, for the Costs page (`backend/.env.example` shows how). Without
   it use is recorded without a cost. Set it before opening the site to more people: prices count only from then on.

To stop saving, remove `DATABASE_URL`; the data stays in the database.

### Changing the schema

Development and the live site use the same database for now, so **every migration is a production
migration**. In this order:

1. Write it so that the backend already running keeps working with it.
2. `npx supabase db push --dry-run`: it must list only the new file.
3. Once approved, `npx supabase db push`.
4. Merge, which deploys the backend that needs it.

Before real participants join, development needs a database of its own. Never point
`TEST_DATABASE_URL` at this one: the tests erase the database they use.

### Roles and the first administrator

Everyone who signs up is a participant. The research team has two more roles, `researcher` and
`admin`, and whoever runs the site has `developer`; what each may do is in one table,
`backend/app/domain/roles.py`. The backend reads the role from `profiles.role` on every request, so a
change applies at once.

The first administrator is made by hand, once:

1. The person creates an account on the site.
2. Copy their id from *Authentication → Users* in the Supabase dashboard.
3. In `backend/`, with `DATABASE_URL` set (in the environment or `.env`):

   ```bash
   uv run python scripts/set_role.py <user id> admin --name "Coordinator"
   ```

   It shows the database host, the role now and the new one, and asks before changing anything. It
   creates the profile if the person has none yet. `--name` is what the team sees. The change goes
   into the access log as made on the command line.

From then on, an administrator invites the others in *Research → Team*. Neither the site nor the
script leaves the team without someone who can manage it, an administrator or a developer.

A developer may do all an administrator may, and their texts stay out of the study's data. They can be
invited on the Team page like anyone else, and removed there by another developer. The script gives the
role to someone already on the team, or changes it:

```bash
uv run python scripts/set_role.py <user id> developer --name "Developer"
```

The same in the SQL editor, which checks and logs nothing:

```sql
insert into profiles (id, role, staff_name) values ('<user id>', 'admin', 'Coordinator')
on conflict (id) do update set role = excluded.role, staff_name = excluded.staff_name;
```

`profiles.participant_code` (such as `P-7K3QX9MD`) is what the team sees instead of a person. The
database gives each profile one and refuses to change it. Who a code belongs to can only be looked
up here, by the user id.

### The invented study

A developer can see the research area with invented data, apart from the study's: no number, list or
file of the real study has it, and nobody else on the team sees it. In `backend/`, with every
migration applied and `DATABASE_URL` set:

```bash
uv run python scripts/seed_demo.py             # 14 participants, 2 groups, 60 days
uv run python scripts/seed_demo.py --remote    # the same on a database that is not on this computer
```

It shows the server and asks first. Its dates end on the day it runs: running it again replaces what it
made, with new participant codes, and touches nothing else. On a local setup the backend still needs
`SUPABASE_URL`, and the site its keys, because that is who signs you in.

### Recovering a deleted document

A deleted document stays in the table for 30 days, then the backend erases it (at startup and once
a day while it runs). Until then an administrator recovers it in *Research → Documents → Deleted*, which shows whose
it is by code. To find it by e-mail, or for someone on the research team, in the SQL editor (this is not
in the access log):

```sql
select d.id, u.email, d.title, d.deleted_at
from documents d join auth.users u on u.id = d.user_id
where d.deleted_at is not null order by d.deleted_at desc;

update documents set deleted_at = null where id = '<id>';
```

Deleting a user in Supabase Auth does not delete their documents: also run
`delete from profiles where id = '<user id>'`, which erases everything of theirs at once.

### Trying the schema

CI applies it to a clean Postgres and to the Supabase local stack on every push. To try it:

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
2. Store the secrets in Secret Manager (`DATABASE_URL`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`).
3. Deploy:
   ```bash
   gcloud run deploy writealoud-backend \
     --image northamerica-northeast1-docker.pkg.dev/<PROJECT>/writealoud/backend \
     --region northamerica-northeast1 --allow-unauthenticated \
     --set-env-vars CORS_ORIGINS=https://<frontend>,SUPABASE_URL=https://<ref>.supabase.co \
     --set-secrets DATABASE_URL=database-url:latest,OPENAI_API_KEY=openai-key:latest,ANTHROPIC_API_KEY=anthropic-key:latest \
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
3. Point the backend's `DATABASE_URL` at the new database. The backend talks to Postgres directly
   (asyncpg, see `docs/architecture.md`), so the move needs no provider-specific code.
4. The `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` statements are harmless outside Supabase: with no
   policies, the table owner keeps full access.

## Schema decisions

- **No audio:** no column or bucket for audio.
- **No version history:** `documents` keeps only the current state (`raw_transcript`, `ai_text`,
  `edited_text`), and `segment_texts` one current text per recording and level.
- **Trash:** a deleted document is erased 30 days later (`deleted_at`).
- **RLS:** enabled with **no policies**, so Supabase's public API (anon key) cannot access anything;
  all access goes through the backend, which scopes every query to the signed-in person.
