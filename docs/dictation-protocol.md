# Dictation WebSocket protocol

How the browser and the backend talk during a dictation: the browser streams microphone audio,
the backend streams back the live transcript and the edited text. This document is the source of
truth for both sides: `backend/app/api/dictation.py` (Pydantic models) and
`frontend/src/features/dictation/` (TypeScript types) mirror it. Change this document first, in
the same PR as the code.

Protocol version: **1**.

## 1. Overview

```
browser                                              backend
───────                                              ───────
open  wss://<api>/ws/dictation
start {level, style, language, ...}   ──────────▶
                                      ◀──────────   ready {session_id, ...}
[binary] PCM audio chunk              ──────────▶
[binary] PCM audio chunk              ──────────▶
                                      ◀──────────   transcript.partial "so I think"
[binary] PCM audio chunk              ──────────▶
                                      ◀──────────   transcript.partial "so I think the main"
                                      ◀──────────   transcript.final   "so I think the main point is"
                                      ◀──────────   edit {revision 1, text "So, I think the main point is"}
   ...                                                ...
stop                                  ──────────▶
                                      ◀──────────   transcript.final   (last words)
                                      ◀──────────   edit {revision N, final edited text}
                                      ◀──────────   done {...}
                                                     close (1000)
```

One WebSocket connection = one **dictation session** = one recording, from pressing record to
pressing stop. To record again, the browser opens a new connection.

## 2. Transport

- Endpoint: `GET /ws/dictation` upgraded to WebSocket (`wss://` in every deployed environment).
- **Text frames** carry JSON control messages, each with a `type` field.
- **Binary frames** carry audio only, and only from client to server. The server never
  sends binary frames in version 1.
- Keep-alive uses WebSocket ping/pong frames (Uvicorn pings every 20 s); there is no JSON ping.
- Field names are `snake_case`. Unknown fields must be ignored by the receiver, so fields can be
  added without bumping the protocol version. Removing or changing a field bumps the version.

## 3. Audio format

| Property    | Value                                         |
| ----------- | --------------------------------------------- |
| Encoding    | PCM, signed 16-bit, little-endian (`pcm_s16le`) |
| Sample rate | 16 000 Hz                                      |
| Channels    | 1 (mono)                                       |
| Chunk size  | ~100 ms of audio = 3 200 bytes (any size from 20 ms to 500 ms is accepted) |
| Container   | none: raw samples, no WAV header               |

The browser produces this with an `AudioWorklet` that downsamples the microphone stream
(usually 44.1 or 48 kHz float32) to 16 kHz int16. Raw PCM avoids the per-browser differences of
`MediaRecorder` (Safari) and is what streaming ASR APIs accept. Both ASR providers in use
(ElevenLabs and AssemblyAI) take this format as is; a future provider that needs another
rate gets resampled in its backend adapter, and the browser format stays the same.

**Audio is never stored.** The backend forwards each chunk to the ASR provider and drops it.

## 4. Client → server messages

### 4.1 `start`

Must be the first message. Audio sent before `start` is a protocol error.

```json
{
  "type": "start",
  "protocol": 1,
  "token": null,
  "document_id": "6f1c2a9e-1b7d-4c55-9a43-0d2f5e8b7c10",
  "segment_id": "b7d0e2f4-3c1a-4e8b-9d6f-1a2b3c4d5e6f",
  "language": "en",
  "level": 2,
  "style": "academic",
  "asr": null,
  "llm": null,
  "audio": { "encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1 }
}
```

| Field         | Type            | Notes |
| ------------- | --------------- | ----- |
| `protocol`    | int             | Must be `1`. |
| `token`       | string \| null  | Supabase Auth access token. Sent in the message, not in the URL, so it does not end up in access logs. `null` = a guest. Checked only at the start; ignored when the server has no sign-in. |
| `document_id` | uuid \| null    | Document the dictation is appended to, one of the signed-in person's (`POST /documents` creates one). `null` = scratch session: nothing is persisted. Always `null` for guests and without a database, where any document is `forbidden`. |
| `segment_id`  | uuid \| null    | Optional. Id for the segment this recording creates, chosen by the client. The client uses the same id when it later saves the document (`PUT /documents/{id}/content`), so a recording is never stored twice, even if `done` was lost. `null` or absent = the server picks one. Ignored in a scratch session. |
| `language`    | string          | The language spoken: `en`, `fr`, `pt`, or `auto` to have it detected (section 5.3). It is not the language of the site. |
| `fallback_language` | string \| null | Optional, for `auto`: the language to edit in until one is detected, such as the one of the person's last recording. Anything but `en`, `fr` or `pt` means `en`. |
| `level`       | int             | Intervention level (`EditLevel`): `1` minimal (fixes grammar, L2 errors, fillers and self-corrections, keeps the person's sentences), `2` medium (also makes sentences read naturally, keeps the order of ideas), `3` maximum (free to reorganize). No level adds or drops information. |
| `style`       | string \| null  | Style or text format (`academic`, `email`, ...); free text until the styles are defined. `null` = neutral. |
| `asr`         | string \| null  | Optional. ASR provider id from `GET /asr/providers` (`elevenlabs`, `assemblyai`, `fake`). `null` or absent = the server's default. On a server with accounts only the research team may send it: from anyone else any value is `bad_message`, so everyone in a study is transcribed by the same model. On a server without sign-in or without a database anyone may. An unknown or disabled provider is `bad_message`. |
| `llm`         | string \| null  | Optional. LLM provider id from `GET /llm/providers` (`openai`, `anthropic`, `fake`), same rules as `asr`. |
| `audio`       | object          | Must match section 3. Present so a future format can be negotiated. |

Level, style and a chosen language are fixed for the whole session. Changing them on text that was already
dictated is a separate REST call (`POST /edit`, section 10), not part of this protocol.

### 4.2 Audio (binary frame)

Raw PCM bytes as described in section 3. No envelope, no sequence number: WebSocket keeps order.

### 4.3 `stop`

The user stopped recording. The server finishes the transcript, runs the final edit pass,
persists the result and answers with `done`. The client keeps the connection open until `done`
(or an error) arrives; audio sent after `stop` is ignored.

```json
{ "type": "stop" }
```

### 4.4 `cancel`

Abort the session: nothing is persisted, no final edit is made. The server answers with `done`
(`cancelled: true`) and closes.

```json
{ "type": "cancel" }
```

## 5. Server → client messages

### 5.1 `ready`

The session is open and the ASR stream is connected. The client may start sending audio only
after `ready`; audio captured before it should be buffered on the client, not dropped.

```json
{
  "type": "ready",
  "session_id": "c0a8f3d2-5e1b-4b7a-9f3e-2a6d8c1e4b90",
  "segment_position": 3,
  "asr": "elevenlabs",
  "asr_model": "scribe_v3_live",
  "llm": "openai",
  "llm_model": "gpt-6-luna",
  "max_duration_s": 600
}
```

| Field              | Notes |
| ------------------ | ----- |
| `session_id`       | Server-generated id, for logs and support. |
| `segment_position` | Position of the segment this session will create in the document (`segments.position`). `null` in a scratch session. |
| `asr`              | Provider id in use (the one requested in `start`, or the default). |
| `asr_model`        | Model in use, for display in debug views. |
| `llm`, `llm_model` | Same for the LLM that edits the text. |
| `max_duration_s`   | The server stops the session after this many seconds of audio (section 7). |

### 5.2 `transcript.partial`

The ASR's current guess for the words being spoken now. Each partial **replaces** the previous
one; it is not appended. Partials are not final and may change completely.

```json
{ "type": "transcript.partial", "text": "so I think the main" }
```

### 5.3 `transcript.final`

A stretch of speech the ASR will no longer change (usually a sentence or a pause-delimited
phrase). Finals are numbered from 0 within the session and arrive in order. After a final, the
current partial is empty until the next `transcript.partial`.

```json
{
  "type": "transcript.final",
  "index": 0,
  "text": "so I think the main point is uh that students they need more time",
  "language": "en",
  "start_ms": 0,
  "end_ms": 4210
}
```

`start_ms` / `end_ms` are offsets from the start of the session's audio.

`language` is the language of the recording so far (`en`, `fr` or `pt`), which its text is edited
and saved in. With `auto` it is the one most of the recording is in, counted in characters, so it can change
from one final to the next and the whole text is then edited again in the new one. A language
that was not detected, or is none of the three, does not count.

**Raw transcript column** = all finals joined with a space, followed by the current partial.

### 5.4 `edit`

The edited version of everything dictated in this session so far. Each `edit` **replaces** the
session's whole edited text; the client never patches text itself.

```json
{
  "type": "edit",
  "revision": 1,
  "text": "So, I think the main point is that students need more time.",
  "through_index": 0,
  "is_final": false,
  "model": "fake",
  "prompt_version": "en/level-2.v1",
  "latency_ms": 840
}
```

| Field            | Notes |
| ---------------- | ----- |
| `revision`       | Increases by 1 with every `edit` in the session. The client ignores an `edit` whose revision is not greater than the last one applied. |
| `text`           | Full edited text of this session (not of the whole document). Paragraphs separated by `\n\n`. |
| `through_index`  | The last `transcript.final` index this edit covers. Finals after it are not reflected yet. |
| `is_final`       | `true` only for the edit produced after `stop`, which is what gets persisted. |
| `model`, `prompt_version`, `latency_ms` | Metrics of the LLM call that produced it. |

Why the whole text and not a patch: incremental editing and the maximum level may
rewrite earlier sentences, and a full replacement can never get out of sync. A two-minute
dictation is a few kilobytes, so the cost is negligible. To show *what* changed, the client diffs
the previous and the new `text`; that is a display concern, not part of the protocol.

**Edited text column** = the document text before this session (fixed, from the document) +
the latest `edit.text`.

When the server calls the LLM is invisible to the client: it just receives `edit` messages. Rule
v1: after every `transcript.final`, the whole session text is edited again. If an edit
is still running when a final arrives, it finishes and is sent, and one more edit follows with
everything dictated so far (finals that arrive close together never leave the column without an
update). On `stop`, any running edit is dropped and the final pass runs.

### 5.5 `error`

```json
{
  "type": "error",
  "code": "asr_unavailable",
  "message": "Speech recognition is temporarily unavailable. Your text so far is safe.",
  "fatal": false
}
```

| Field     | Notes |
| --------- | ----- |
| `code`    | Machine-readable, from the table below. The client chooses what to show by `code`. |
| `message` | English, safe to log; not meant to be shown verbatim to participants. |
| `fatal`   | `true`: the server closes the connection right after. `false`: the session continues (e.g. one LLM call failed and the next trigger will retry). |

| Code                 | Fatal | When |
| -------------------- | ----- | ---- |
| `bad_message`        | yes   | Invalid JSON, unknown `type`, missing field, audio before `start`, second `start`. |
| `unsupported_protocol` | yes | `protocol` is not 1. |
| `unsupported_audio`  | yes   | `audio` does not match section 3, or a chunk has an odd byte count or is over 32 KB. |
| `unauthorized`       | yes   | The token sent is invalid or expired. A missing token is a guest, not an error. |
| `forbidden`          | yes   | `document_id` does not exist, was deleted or belongs to someone else (same answer for all), or documents are off. |
| `save_failed`        | no    | Writing the recording to the document failed. Sent just before `done`, which then reports nothing persisted; the client still has the text and saves it itself (section 6). |
| `limit_exceeded`     | no    | Session duration or usage/spending cap reached. The server then ends the session as if `stop` had been received: final edit, persistence, `done`. |
| `asr_unavailable`    | both  | ASR provider failed. Non-fatal while the server retries; fatal when it gives up. |
| `llm_unavailable`    | no    | An edit call failed; the raw transcript keeps flowing and the next trigger retries. |
| `internal`           | yes   | Unexpected server error. |

### 5.6 `done`

Last message of a session that ended normally (`stop`, `cancel`, or `limit_exceeded`). The server
closes the connection right after with code 1000.

```json
{
  "type": "done",
  "cancelled": false,
  "segment_position": 3,
  "raw_transcript": "so I think the main point is uh that students they need more time",
  "ai_text": "So, I think the main point is that students need more time.",
  "speech_duration_ms": 4210,
  "segment_id": "b7d0e2f4-3c1a-4e8b-9d6f-1a2b3c4d5e6f",
  "document_revision": 7
}
```

`raw_transcript` and `ai_text` are exactly what was persisted (empty and not persisted when
`cancelled`, in a scratch session, when nothing was said, or after `save_failed`), so the client
can reconcile its view. `raw_transcript` has one ASR final per line. `segment_id` and
`document_revision` (the document's revision after the write, see `PUT /documents/{id}/content`)
are `null` whenever nothing was persisted.

## 6. Persistence

One session creates **one row in `segments`**, appended after the document's last segment,
written once, on `stop` (or `limit_exceeded`), after the final edit: `raw_transcript` (the finals,
one per line), `ai_text` (the final `edit`), level, style, language, `asr_model`, `llm_model`,
`prompt_version`, `speech_duration_ms` and the LLM latency. Its text at the recording's level goes
to `segment_texts` (the AI text, or the transcript if no edit succeeded). The level is added to the
document's `levels`, and the document's `raw_transcript`, `ai_text` and `revision` are updated.
Nothing is written during the session; a cancelled or silent session writes nothing.

If the connection drops before `done`, or the write fails (`save_failed`), nothing is lost: the
client has the text on screen and saves it with the rest of the document
(`PUT /documents/{id}/content`, under the same `segment_id`).

## 7. Limits and connection closing

| Limit                     | Value (configurable) | On breach |
| ------------------------- | -------------------- | --------- |
| Audio per session         | 600 s                | `limit_exceeded`, then as if `stop` |
| Single audio chunk        | 32 KB                | `unsupported_audio` |
| Time to receive `start`   | 10 s after connect   | close 1008 without a message |
| Silence after `stop`      | server finishes within 15 s | `internal` if it cannot |

The client also stops a forgotten recording on its own: after 60 s without speech it
asks "Still recording?", and after 15 s more it sends `stop` as usual. These values are
`VITE_SILENCE_*` settings of the frontend; the server sees an ordinary `stop`.

| Close code | Meaning |
| ---------- | ------- |
| 1000       | Normal end after `done`. |
| 1008       | The client broke the protocol: after `bad_message`, `unsupported_protocol`, `unsupported_audio`, `unauthorized`, `forbidden`, or no `start` in time. |
| 1011       | The server failed: after a fatal `internal` or `asr_unavailable`. |

If the connection drops without `done` (network loss), the client shows the text it already has
and offers to continue in a new session.

## 8. Example: complete session

```
→ {"type":"start","protocol":1,"token":null,"document_id":null,"language":"en","level":1,
   "style":null,"asr":null,"llm":null,"audio":{"encoding":"pcm_s16le","sample_rate":16000,"channels":1}}
← {"type":"ready","session_id":"c0a8…","segment_position":null,"asr":"fake","asr_model":"fake",
   "llm":"fake","llm_model":"fake","max_duration_s":600}
→ [3200 bytes] × n
← {"type":"transcript.partial","text":"hello"}
← {"type":"transcript.partial","text":"hello this is a"}
← {"type":"transcript.final","index":0,"text":"hello this is a test","language":"en","start_ms":0,"end_ms":1900}
← {"type":"edit","revision":1,"text":"Hello, this is a test.","through_index":0,"is_final":false,
   "model":"fake","prompt_version":"en/level-1.v1","latency_ms":310}
→ {"type":"stop"}
← {"type":"edit","revision":2,"text":"Hello, this is a test.","through_index":0,"is_final":true,
   "model":"fake","prompt_version":"en/level-1.v1","latency_ms":290}
← {"type":"done","cancelled":false,"segment_position":null,"raw_transcript":"",
   "ai_text":"","speech_duration_ms":1900}
   (close 1000)
```

## 9. Providers and the fake ones

`GET /asr/providers` and `GET /llm/providers` list every ASR and LLM adapter the backend has, whether it is enabled and why not,
and the default:

```json
{
  "default": "elevenlabs",
  "providers": [
    { "id": "elevenlabs", "label": "ElevenLabs Scribe v3 Live", "model": "scribe_v3_live", "enabled": true, "reason": null },
    { "id": "assemblyai", "label": "AssemblyAI Universal-3.6 Pro", "model": "universal-3-6-pro", "enabled": false, "reason": "Not enabled" },
    { "id": "fake", "label": "Fake (scripted text, no cost)", "model": "fake", "enabled": true, "reason": null }
  ]
}
```

A provider is enabled when it is listed in `ASR_ENABLED` / `LLM_ENABLED` (comma-separated; the
first usable one is the default) and has its API key. The choice of providers is recorded in tasks
20 and 21 (ASR: ElevenLabs, AssemblyAI as the alternative) and 24 and 25 (LLM: OpenAI GPT-6 Luna,
Claude Haiku 5.5 as the alternative).

With `ASR_ENABLED=fake` (the default) the backend uses an ASR that ignores the audio content and emits a
scripted transcript at speaking pace (a partial every ~300 ms of audio received, a final every
few seconds). With `LLM_ENABLED=fake` the editor capitalizes and punctuates the text without
calling any API. Together they let the whole flow run with no API keys and no cost.

## 10. Re-editing without audio: `POST /edit`

The writing screen keeps the text of each recording at every level the person has (one tab per
level). To make a level that doesn't exist yet, and to bring a new recording to the levels it wasn't
recorded at, it sends each recording's transcript again, as the session sends it to the LLM: the
finals joined with line breaks. One request per recording; nothing is stored (until documents exist).

```
POST /edit
{"text": "so i think uh the the point
and that is all", "level": 3, "language": "en",
 "style": null, "llm": null}

200 {"text": "So I think the point. And that is all.", "llm": "fake", "model": "fake",
     "prompt_version": "en/level-3.fake", "latency_ms": 310}
```

`text` is 1 to 20,000 characters, `level` 1 to 3, `llm` follows the same rules as in `start`.
Errors: `422` for an invalid body, `400 {"detail": "bad_message"}` for an unknown or disabled
provider, `403 {"detail": "forbidden"}` for an `llm` from someone who may not choose, `502 {"detail": "llm_unavailable"}` when the model fails. Guests may call it; a signed-in person sends
`Authorization: Bearer <token>`, and gets `401 {"detail": "unauthorized"}` if the token is invalid or
`503 {"detail": "auth_unavailable"}` if it cannot be checked right now.

## 11. Open points

- When the server triggers an `edit` (v1 in section 5.4; to revisit after testing with real speech).
- Whether an edit may rewrite text dictated in earlier sessions of the same document (currently: no, only this session's text).
- Reconnecting a dropped session without losing what was said.
