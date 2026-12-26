-- What the paid services were used for: each text edit and each speech recognition session.
-- Numbers and names of models only: never text, never audio.

create table public.service_usage (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  user_id        uuid references public.profiles (id) on delete set null,
  guest          boolean not null,
  service        text not null check (service in ('asr', 'llm')),
  provider       text not null,
  model          text not null,
  origin         text not null check (origin in ('dictation', 'level')),
  outcome        text not null check (outcome in ('done', 'cancelled', 'failed')),
  duration_ms    integer not null check (duration_ms >= 0),
  audio_ms       integer check (audio_ms >= 0),
  input_tokens   integer check (input_tokens >= 0),
  output_tokens  integer check (output_tokens >= 0),
  price          jsonb,
  cost_usd       numeric(14, 8) check (cost_usd >= 0)
);

comment on table public.service_usage is
  'One row for each edit (llm) and each speech recognition session (asr). Kept when the person is erased, without them: it is what was spent.';
comment on column public.service_usage.guest is
  'Made without an account. user_id is null for guests and for people erased since.';
comment on column public.service_usage.origin is
  'dictation = during or at the end of a recording; level = POST /edit, another level of a finished one.';
comment on column public.service_usage.duration_ms is
  'How long it took: of an edit, its delay; of a recognition session, how long it was open.';
comment on column public.service_usage.audio_ms is 'Audio sent to the service. Only asr.';
comment on column public.service_usage.price is
  'The price used, in USD, as in USAGE_PRICES. Null when the model had none.';
comment on column public.service_usage.cost_usd is
  'Estimated. Null when there was no price, or when the service did not say what it counted.';

create index service_usage_created_at_idx on public.service_usage (created_at);

alter table public.service_usage enable row level security;
