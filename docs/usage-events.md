# Usage events

What WriteAloud records about how people use it, for the research. Only for people with an account,
on a server with sign-in and a database. A guest leaves nothing.

**Never any text.** An event says what someone did, not what they wrote or said. Every field is a
number, true or false, or a value of a short fixed list, so none could carry text. The backend checks
each event against the catalog in `backend/app/domain/events.py` and leaves out what is not in it.
Tests check that no field could hold text, and that this page, the catalog and the browser's list
(`frontend/src/features/events/track.ts`) are the same. The list is a proposal the research team has yet
to confirm.

Events are rows of `events`: `user_id`, `document_id` (when it is about one), `type`, `payload` and
`created_at`, the time it happened. They are erased with the person, and with the document they are
about. Events of people on the research team are recorded too, and left out of everything the team
sees, like their documents.

- **server** events are recorded where they happen, after the answer is on its way.
- **browser** events go to `POST /events` a few seconds later, a few at a time, with their age. An event
  about a document that is not the person's is dropped.
- Failing to record, or a database that is down, never gets in anyone's way: the event is lost.
  Closing the browser at once can lose the last few.
- Nothing is recorded per key or per mouse movement.

## The list

| Type | Source | Fields | When |
| --- | --- | --- | --- |
| `document_created` | server | none | A document was made, with its first recording or title. |
| `document_opened` | server | none | A saved document was opened. A reload opens it again, and so does a save that finds another tab's change. |
| `document_saved` | server | `level`, `levels`, `recordings` | The writing screen saved its state: a recording, a new version, undo or clear. |
| `document_deleted` | server | none | Its owner deleted it. |
| `dictation_started` | server | `level`, `saved` | A recording started. |
| `dictation_ended` | server | `level`, `outcome`, `speech_ms` | It ended. Each start has one end, unless the server itself stopped. |
| `version_generated` | server | `level`, `ok`, `latency_ms`, `chars_in`, `chars_out` | The text of one recording was made at another level. A document with three recordings gives three. |
| `level_chosen` | browser | `level` | A level was picked that has no text yet: before the first recording, or to make it. |
| `level_viewed` | browser | `level` | The person switched to a version they already have. |
| `undo` | browser | `change` | Undo. |
| `clear` | browser | none | Clear. |
| `text_copied` | browser | `level` | The version on screen was copied. |
| `text_downloaded` | browser | `level`, `format` | It was downloaded. |
| `read_aloud` | browser | `action`, `level`, `rate` | A button of the read-aloud player. Reaching the end by itself is not recorded. |

## Fields

| Field | Values |
| --- | --- |
| `level` | 1 Minimal, 2 Medium, 3 Maximum |
| `levels` | how many levels the document has a version at, 0 to 3 |
| `recordings` | recordings in the document |
| `saved` | true if it goes into a document |
| `outcome` | `stopped` by the person or by silence, `limit` (10 minutes), `cancelled`, `failed` (the server or the speech service), `disconnected` |
| `speech_ms` | audio received, in milliseconds |
| `ok` | false if the text could not be made |
| `latency_ms` | how long it took, in milliseconds |
| `chars_in` | characters of the transcript sent |
| `chars_out` | characters of the text made, 0 if none |
| `change` | what was undone: `recording` or `clear` |
| `format` | `txt` or `docx` |
| `action` | `play`, `pause`, `resume` or `stop` |
| `rate` | reading speed, 1 = normal |

## Adding one

1. A line in `CATALOG` (`backend/app/domain/events.py`). Fields can only be numbers, true or false, or
   `Literal` values.
2. A row in the table above, and one for each new field.
3. Record it: `record(...)` from `app/api/events.py` in a route, or `track(...)` in the browser, with a line
   in its list.

Do not change what an existing event means: older rows would read wrong. Add another type.

## What made each text

Next to each text in `segment_texts` are `llm_model` and `prompt_version`. For the level a recording was
made at, the server writes them itself. For a level made later, the browser sends back what `POST /edit`
answered, when it saves. **The server believes it as it comes**: someone could alter it in their own
browser, for their own text. A page from before this change does not send it, and the value is then null.
