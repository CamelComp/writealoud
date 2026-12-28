# Data dictionary

The CSV files of the research area (Research → Overview, Participants or Documents → Export): one table each, one row per line. A test checks that this
page has every column, in the order of the file (`COLUMNS` in `backend/app/domain/exports.py`).

## About every file

- **Participants are a code**, such as `P-7K3QX9MD`: no e-mail, no name, no internal id. The code is the
  same in every file and joins them, and so do `document_id` and `recording_id`.
- **Texts can still name people.** Whatever the code says, someone may have said their own name, or somebody
  else's. The columns marked "text" are only there if the export was made with texts. Keep such files as you
  would keep the recordings themselves.
- The files obey the filters on screen. People on the team and documents in the trash are not in them.
- Dates end in `_utc` and are in UTC, as `YYYY-MM-DD HH:MM:SS`. `_ms` is milliseconds. `true` and `false`
  are words. An empty cell means not known or does not apply, never zero.
- Rows go from the oldest to the newest.
- Each download is in the access log, with the filters and the number of rows.

**Two kinds of file.** Both are UTF-8 with a byte-order mark, so accents open right.

| Separator | Decimals | For | In R |
| --- | --- | --- | --- |
| Comma | `0.5` | Excel in English, pandas, SPSS | `read.csv(f, fileEncoding = "UTF-8-BOM")` |
| Semicolon | `0,5` | Excel in French and in Portuguese | `read.csv2(f, fileEncoding = "UTF-8-BOM")` |

**A `'` in front of some texts.** A text that starts with `=`, `+`, `-`, `@`, a tab, a carriage return or `'`
has one `'` added in front, so that Excel shows it instead of running it as a formula. To have the exact text
back, take one `'` off the front of the cells that start with it: `sub("^'", "", x)` in R.

**A file that ends in `THIS FILE IS INCOMPLETE`** was cut by an error. The page does not save such a file; if one
gets saved in another way, do not use it.

Levels are 1 Minimal, 2 Medium, 3 Maximum.

## `documents`

One row for each document with a recording in the filters.

| Column | Unit | What it is |
| --- | --- | --- |
| `document_id` | | The document. |
| `participant` | | Its owner's code. |
| `group` | | The study group its owner was in at its first recording in the filters. Empty for none. |
| `created_at_utc` | UTC | When it was created. |
| `updated_at_utc` | UTC | Its last change, of any kind. |
| `first_recording_at_utc` | UTC | Its first recording in the filters. |
| `last_recording_at_utc` | UTC | Its last recording in the filters. |
| `recordings` | count | Recordings in the filters. |
| `speech_ms` | ms | Their duration, added up. |
| `recordings_without_duration` | count | Those of unknown duration, missing from `speech_ms`. |
| `language` | | The language most of its recordings are in: `en`, `fr` or `pt`. |
| `level_on_screen` | 1 to 3 | The level its owner had on screen at the last save. |
| `has_level_1` | true/false | It has a version at Minimal. |
| `has_level_2` | true/false | It has a version at Medium. |
| `has_level_3` | true/false | It has a version at Maximum. |
| `has_manual_edit` | true/false | Its owner edited the text by hand. |
| `title` | text | Its title. |
| `edited_text` | text | The text edited by hand, whole. |

## `recordings`

One row for each recording. A document with three recordings gives three.

| Column | Unit | What it is |
| --- | --- | --- |
| `recording_id` | | The recording. |
| `document_id` | | Its document. |
| `participant` | | Who recorded it. |
| `group` | | The study group they were in when they recorded. Empty for none. |
| `number_in_document` | count | Its place in the document, from 1. |
| `created_at_utc` | UTC | When it was saved, as it ended. |
| `level` | 1 to 3 | The level it was recorded at. |
| `style` | | The style chosen, when there is one. |
| `language` | | The language spoken, chosen or detected: `en`, `fr` or `pt`. One per recording: the one most of it is in. |
| `connection_dropped` | true/false | The connection dropped, so the end may be missing. |
| `speech_ms` | ms | Its duration. |
| `asr_model` | | The model that transcribed it. |
| `asr_latency_ms` | ms | How long the transcript took. |
| `llm_model` | | The model that edited it when it ended. |
| `prompt_version` | | The version of the prompt used then. |
| `llm_latency_ms` | ms | How long that editing took. |
| `transcript` | text | What was said, as the speech service wrote it. |
| `first_ai_text` | text | What the AI gave when the recording ended, at `level`. |
| `text_level_1` | text | The text now at Minimal. |
| `text_level_2` | text | The text now at Medium. |
| `text_level_3` | text | The text now at Maximum. |

## `measures`

One row for each recording **and level**: a recording with texts at three levels gives three. What changed between
the transcript and the text now at that level. [`analysis-measures.md`](analysis-measures.md) defines each number.

| Column | Unit | What it is |
| --- | --- | --- |
| `recording_id` | | The recording. |
| `document_id` | | Its document. |
| `participant` | | Who recorded it. |
| `group` | | The study group they were in when they recorded. Empty for none. |
| `recording_created_at_utc` | UTC | When the recording was saved. |
| `level` | 1 to 3 | The level of the text measured. |
| `recorded_at_this_level` | true/false | It was recorded at this level; false when the version was made later. |
| `llm_model` | | The model that made this text. Empty for those from before it was kept. |
| `prompt_version` | | The version of the prompt that made it. Empty in the same cases. |
| `words_before` | words | Words in the transcript. |
| `words_after` | words | Words in the text. |
| `words_kept` | words | Words in both, in the same order. |
| `words_removed` | words | `words_before` − `words_kept`. |
| `words_added` | words | `words_after` − `words_kept`. |
| `share_kept` | 0 to 1 | `words_kept` ÷ `words_before`. Empty when nothing was said. |
| `sentences_after` | sentences | Sentences in the text. |
| `words_per_sentence` | words | `words_after` ÷ `sentences_after`. |
| `hesitations_before` | words | Hesitations in the transcript. |
| `hesitations_removed` | words | Those that left. |
| `calculation_version` | | The version of the calculation. Do not mix files with different ones. |

To have one number for each participant, add up the words and divide after: the average of `share_kept` gives
a short recording the same weight as a long one.

## `events`

One row for each usage event. [`usage-events.md`](usage-events.md) says when each happens, and explains its fields. With a level in
the filters, only events about a document with that level.

| Column | Unit | What it is |
| --- | --- | --- |
| `event_id` | | The event. |
| `participant` | | Who did it. |
| `group` | | The study group they were in when it happened. Empty for none. |
| `document_id` | | The document it is about, if any. |
| `created_at_utc` | UTC | When it happened. |
| `type` | | What happened, such as `dictation_ended`. |
| `action` | | Read aloud: `play`, `pause`, `resume` or `stop`. |
| `change` | | What was undone: `recording` or `clear`. |
| `chars_in` | characters | Characters of the transcript sent to be edited. |
| `chars_out` | characters | Characters of the text made; 0 if none. |
| `format` | | Format of the download: `txt` or `docx`. |
| `latency_ms` | ms | How long the version took to make. |
| `level` | 1 to 3 | The level it is about. |
| `levels` | 0 to 3 | How many levels the document has a version at. |
| `ok` | true/false | False if the version could not be made. |
| `outcome` | | How a recording ended: `stopped`, `limit`, `cancelled`, `failed` or `disconnected`. |
| `rate` | 1 = normal | Speed of the read-aloud voice. |
| `recordings` | count | Recordings in the document when it was saved. |
| `saved` | true/false | The recording goes into a document. |
| `speech_ms` | ms | Audio received in the recording. |

A cell is empty when the event has no such field.
