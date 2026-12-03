# WriteAloud

Protótipo de **escrita por fala** para quem escreve em inglês como segunda língua.

A pessoa dita, um ASR transcreve ao vivo e um LLM edita o texto em **3 níveis de interferência**,
sempre **sem mudar o sentido**:

| Nível | O que o LLM pode fazer                              |
| ----- | --------------------------------------------------- |
| 1     | Leve: só pontuação e capitalização                  |
| 2     | Médio: gramática e escolha de palavras              |
| 3     | Pesado: reestrutura frases e parágrafos             |

> **Estado atual:** só a fundação. ASR, LLM e TTS ainda **não** estão implementados, só as interfaces
> em `backend/app/services/`.

Privacidade: **o áudio nunca é guardado.** Ele é processado em memória e descartado. O banco guarda
só texto e métricas.

## Stack

| Parte    | Tecnologia                                                       | Deploy previsto            |
| -------- | ---------------------------------------------------------------- | -------------------------- |
| Frontend | React 19 + Vite + TypeScript + Tailwind v4 (site estático puro)  | Vercel                     |
| Backend  | FastAPI (Python 3.12) + WebSocket, gerenciado com `uv`, em Docker | Render                     |
| Banco    | Supabase (Postgres padrão), schema só via migrations do CLI      | Supabase, região Canadá    |
| CI       | GitHub Actions: lint, testes, build, docker build e migrations   | (sem deploy ainda)         |

```
write-aloud/
├── frontend/              # React + Vite (sai em frontend/dist)
├── backend/
│   ├── app/
│   │   ├── api/           # rotas HTTP e WebSocket
│   │   ├── core/          # config (pydantic-settings) e logging (structlog)
│   │   └── services/      # asr/, llm/, tts/: interfaces (Protocol), sem implementação
│   ├── prompts/en/        # prompts versionados por língua (fr/ e pt/ depois)
│   ├── tests/
│   └── Dockerfile
├── supabase/
│   ├── config.jsonc
│   └── migrations/
└── .github/workflows/ci.yml
```

## Como rodar local

Pré-requisitos: Node 24+, [uv](https://docs.astral.sh/uv/), [Supabase CLI](https://supabase.com/docs/guides/local-development)
(ou `npx supabase`) e Docker (para o Supabase local e para testar a imagem do backend).

### 1. Supabase local

```bash
npx supabase start          # sobe Postgres + Studio em Docker e aplica supabase/migrations/
npx supabase status         # mostra API URL e a secret key
```

Para recriar o banco do zero aplicando todas as migrations: `npx supabase db reset`.
Nova migration: `npx supabase migration new <nome>`.

### 2. Backend

```bash
cd backend
cp .env.example .env        # preencha SUPABASE_URL / SUPABASE_SECRET_KEY (local: `supabase status`; nuvem: Project Settings → API Keys)
uv sync
uv run uvicorn app.main:app --reload        # http://localhost:8000/health
```

- `GET /health`: `{"status": "ok", "version": "..."}`
- `WS /ws/echo`: devolve cada mensagem recebida (texto ou binário)
- Docs interativas: http://localhost:8000/docs

```bash
uv run pytest                               # testes
uv run ruff check . && uv run ruff format --check .   # lint
uv run ruff format .                        # formatar
```

Pela imagem Docker (do mesmo jeito que roda no Render / Cloud Run):

```bash
docker build -t writealoud-backend ./backend
docker run --rm -p 8000:8000 --env-file backend/.env writealoud-backend
docker run --rm -e PORT=9000 -p 9000:9000 writealoud-backend   # respeita PORT
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local  # VITE_API_URL=http://localhost:8000
npm install
npm run dev                 # http://localhost:5173
```

A página inicial mostra se o backend respondeu ao `/health`.

```bash
npm run lint                # eslint
npm run format              # prettier --write
npm run build               # gera frontend/dist
```

### Variáveis de ambiente

**Backend** (`backend/.env.example`):

| Variável               | Para quê                                                        |
| ---------------------- | --------------------------------------------------------------- |
| `CORS_ORIGINS`         | Origens permitidas, separadas por vírgula                       |
| `SUPABASE_URL`         | URL do projeto Supabase                                         |
| `SUPABASE_SECRET_KEY`  | secret key `sb_secret_...` (só no backend, nunca no frontend)   |
| `OPENAI_API_KEY`       | Provedor de IA (ainda não usado)                                |
| `ANTHROPIC_API_KEY`    | Provedor de IA (ainda não usado)                                |
| `LOG_FORMAT`           | `json` (padrão, produção) ou `console`                          |
| `LOG_LEVEL`            | `INFO`, `DEBUG`...                                              |
| `PORT`                 | Porta HTTP (Render e Cloud Run definem automaticamente)         |

**Frontend** (`frontend/.env.example`): `VITE_API_URL`, embutida no build.

## Como migrar de provedor

A stack foi montada para não depender de recurso exclusivo de nenhum provedor. O caminho-alvo é o
**Google Cloud**, mas os passos valem para qualquer lugar.

### Frontend: Vercel → Cloud Storage + CDN / Firebase Hosting / qualquer host estático

O frontend é **estático puro** (sem serverless functions, middleware nem `vercel.json`).

1. `cd frontend && VITE_API_URL=https://<novo-backend> npm run build`
2. Publique `frontend/dist/` no novo host:
   - **Firebase Hosting:** `firebase init hosting` (public = `frontend/dist`, SPA rewrite para `/index.html`) e `firebase deploy`.
   - **Cloud Storage + Cloud CDN:** `gcloud storage cp -r frontend/dist/* gs://<bucket>`, com
     `index.html` como página principal e de erro (fallback de SPA).
3. Troque o DNS e adicione o novo domínio em `CORS_ORIGINS` do backend.

### Backend: Render → Cloud Run

A imagem é um container comum que escuta em `$PORT`, que é exatamente o contrato do Cloud Run.

1. Build e push da imagem para o Artifact Registry:
   ```bash
   gcloud artifacts repositories create writealoud --repository-format=docker --location=northamerica-northeast1
   gcloud builds submit ./backend --tag northamerica-northeast1-docker.pkg.dev/<PROJETO>/writealoud/backend
   ```
2. Guarde os segredos no Secret Manager (`SUPABASE_SECRET_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`).
3. Deploy:
   ```bash
   gcloud run deploy writealoud-backend \
     --image northamerica-northeast1-docker.pkg.dev/<PROJETO>/writealoud/backend \
     --region northamerica-northeast1 --allow-unauthenticated \
     --set-env-vars CORS_ORIGINS=https://<frontend>,SUPABASE_URL=https://<ref>.supabase.co \
     --set-secrets SUPABASE_SECRET_KEY=supabase-secret-key:latest,OPENAI_API_KEY=openai-key:latest,ANTHROPIC_API_KEY=anthropic-key:latest \
     --timeout 3600 --session-affinity
   ```
   `--timeout 3600` e `--session-affinity` importam para as conexões WebSocket longas do ditado.
4. Atualize `VITE_API_URL` do frontend e refaça o build.

`northamerica-northeast1` (Montreal) mantém os dados no Canadá, como o Supabase.

### Banco: Supabase → Cloud SQL (ou qualquer Postgres)

O schema é Postgres padrão: sem Edge Functions, sem Storage, sem policies ligadas a `auth.uid()`,
sem referência a `auth.users`.

1. Crie o Postgres de destino (ex.: Cloud SQL para PostgreSQL 17 em `northamerica-northeast1`).
2. Aplique o schema rodando os arquivos de `supabase/migrations/` em ordem
   (`psql "$DATABASE_URL" -f supabase/migrations/<arquivo>.sql`), ou faça dump direto:
   ```bash
   pg_dump --no-owner --no-privileges --schema=public "$SUPABASE_DB_URL" > dump.sql
   psql "$NEW_DATABASE_URL" -f dump.sql
   ```
3. No backend, troque o cliente Supabase por uma conexão Postgres direta (ex.: `DATABASE_URL` +
   `asyncpg`). Mantenha o acesso ao banco atrás de uma camada própria em `app/services/` para que essa
   troca fique num único lugar.
4. Os comandos `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` são inofensivos fora do Supabase: sem
   policies, quem é dono das tabelas continua com acesso total.

## Decisões de schema

- **Sem áudio:** nenhum campo nem bucket de áudio.
- **Sem histórico de versões:** `documents` guarda só o estado atual.
- **RLS:** ligado e **sem policies**, então a API pública do Supabase (anon key) não acessa nada; todo
  acesso passa pelo backend com a secret key. As policies ligadas ao login virão numa migration
  futura, quando o modelo de autenticação for decidido.
