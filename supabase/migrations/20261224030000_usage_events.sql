-- Usage events for the research, and which model made each text.
-- `events` exists since the first migration; what may go into it is decided by the catalog in
-- backend/app/domain/events.py (docs/usage-events.md). It never holds text.

comment on table public.events is
  'What people with an account do, never what they write. Types and payloads: docs/usage-events.md.';

-- A version of another level was made without keeping what made it.
alter table public.segment_texts
  add column llm_model text,
  add column prompt_version text;

comment on column public.segment_texts.llm_model is
  'The model that made this text. Null when not known. For a level made after the recording it comes from the browser.';
comment on column public.segment_texts.prompt_version is
  'The prompt version that made this text, known or not together with llm_model.';

-- What the recordings themselves already say: the text that is still the AI's first answer.
update public.segment_texts t
set llm_model = s.llm_model, prompt_version = s.prompt_version
from public.segments s
where s.id = t.segment_id and s.level = t.level and s.ai_text = t.text and s.llm_model is not null;
