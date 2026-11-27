-- =============================================================================
-- WriteAloud: schema inicial
-- =============================================================================
-- Decisões registradas aqui de propósito:
--
-- * SEM ÁUDIO: nenhum campo, tabela ou bucket guarda áudio. O áudio é processado
--   em memória pelo backend e descartado. Só texto e métricas são persistidos.
--
-- * SEM HISTÓRICO DE VERSÕES: `documents` guarda apenas o estado atual
--   (transcricao_bruta, texto_ia, texto_editado). Não existe tabela de versões.
--
-- * RLS AINDA NÃO AMARRADA A auth.uid(): o login pode acabar fora do Supabase
--   (ex.: provedor próprio do estudo), então `profiles.id` NÃO referencia
--   `auth.users` e não há policies baseadas em auth.uid().
--   Para não expor as tabelas pela API pública (PostgREST com a anon key), o RLS
--   fica LIGADO e SEM POLICIES: anon/authenticated não leem nem escrevem nada.
--   Todo acesso passa pelo backend FastAPI com a service key (que ignora RLS).
--   Quando o modelo de login for decidido, adicionar as policies numa migration nova.
--
-- * Postgres padrão: nada de extensões exóticas nem Edge Functions, para que o
--   schema rode em qualquer Postgres (ex.: Cloud SQL) se o projeto sair do Supabase.
-- =============================================================================

-- gen_random_uuid() é nativo no Postgres 13+.

-- -----------------------------------------------------------------------------
-- updated_at automático
-- -----------------------------------------------------------------------------
create or replace function public.set_atualizado_em()
returns trigger
language plpgsql
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key default gen_random_uuid(),
  papel      text not null default 'participante'
             check (papel in ('participante', 'pesquisador')),
  criado_em  timestamptz not null default now()
);

comment on table public.profiles is
  'Pessoas no estudo. Não referencia auth.users: o login pode ficar fora do Supabase.';

-- -----------------------------------------------------------------------------
-- documents
-- -----------------------------------------------------------------------------
create table public.documents (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  titulo             text not null default '',
  lingua             text not null default 'en',
  nivel              smallint not null default 1 check (nivel between 1 and 3),
  estilo             text,
  transcricao_bruta  text not null default '',
  texto_ia           text not null default '',
  texto_editado      text,  -- nulo até a primeira edição manual
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);

comment on column public.documents.nivel is
  'Nível de interferência do LLM: 1 = só pontuação, 2 = gramática, 3 = reestrutura. Nunca muda o sentido.';
comment on column public.documents.texto_editado is
  'Texto após edição manual da pessoa. Nulo enquanto ela não editou nada.';

create index documents_user_id_idx on public.documents (user_id);

create trigger documents_set_atualizado_em
  before update on public.documents
  for each row execute function public.set_atualizado_em();

-- -----------------------------------------------------------------------------
-- segments: cada trecho falado, com o que o ASR e o LLM produziram e as métricas
-- -----------------------------------------------------------------------------
create table public.segments (
  id                 uuid primary key default gen_random_uuid(),
  document_id        uuid not null references public.documents (id) on delete cascade,
  ordem              integer not null check (ordem >= 0),
  transcricao_bruta  text not null,
  texto_ia           text,
  nivel              smallint not null check (nivel between 1 and 3),
  estilo             text,
  lingua             text not null default 'en',
  modelo_asr         text,
  modelo_llm         text,
  versao_prompt      text,
  duracao_fala_ms    integer check (duracao_fala_ms >= 0),
  latencia_asr_ms    integer check (latencia_asr_ms >= 0),
  latencia_llm_ms    integer check (latencia_llm_ms >= 0),
  criado_em          timestamptz not null default now(),
  unique (document_id, ordem)
);

comment on table public.segments is
  'Trechos de fala de um documento. Guarda só texto e métricas, nunca áudio.';

-- -----------------------------------------------------------------------------
-- events: log de interação para a pesquisa
-- -----------------------------------------------------------------------------
create table public.events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references public.profiles (id) on delete cascade,
  document_id  uuid references public.documents (id) on delete cascade,
  tipo         text not null,
  dados        jsonb not null default '{}'::jsonb,
  criado_em    timestamptz not null default now()
);

create index events_user_id_criado_em_idx on public.events (user_id, criado_em);
create index events_document_id_criado_em_idx on public.events (document_id, criado_em);
create index events_tipo_idx on public.events (tipo);

-- -----------------------------------------------------------------------------
-- RLS ligado e sem policies (ver cabeçalho): só a service key acessa.
-- -----------------------------------------------------------------------------
alter table public.profiles  enable row level security;
alter table public.documents enable row level security;
alter table public.segments  enable row level security;
alter table public.events    enable row level security;
