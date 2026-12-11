---
version: 1
slug: "frontend-src-features-write-writescreen-tsx"
primary_target: "frontend/src/features/write/WriteScreen.tsx"
related_targets: []
---

# Writing screen (dictation flow)

Mode: **Operate**. Tasks 29 (flow), 30 (draft), 31 (final screen).

## Job and audience
An L2 English student in a research study opens the tool to write a text by speaking. They choose how
much the AI may change, press the microphone, speak, and watch their words become written English
while keeping authorship. Researchers use the same screen in the live CALICO 2027 demo (projector).

## Flow (approved by João, 2026-12-07)
1. Choose a level (Minimal / Medium / Maximum): tabs in the Edited text title row, each with a
   one-sentence hint in a tooltip. Default: Medium.
2. Press the microphone (or Alt+R). First time: the browser asks for microphone permission.
3. While recording: the raw transcript fills "What you said" (left) live; "Edited text" (right) is
   re-edited each time the ASR closes a stretch of speech; a muted line under the edited text says the
   new words will be edited after a brief pause. Raw words never appear in the edited pane (João,
   2026-12-07: showing them there made the panes look like they swapped). Level is locked.
4. Stop: one final pass ("Finishing the text…"), then the recording becomes a segment of the document.
5. Recording again **appends a new segment; earlier segments stay fixed** (only the current recording is
   reorganized, even at Maximum).
6. **Versions (João, 2026-12-11).** Once there is text, each level tab is a version of the whole
   text. A level without one shows "+"; opening it offers "Generate <level> version", which edits
   each recording's transcript again at that level (`POST /edit`, task 27) and fills the tab. One
   tab per level, never two of the same. The open tab is the version on screen and the level of the
   next recording; a new recording is then also edited at every other level the person has, so all
   versions stay complete.
7. Actions, on the dock, shown only once there is text (none in the empty state): on the left Undo
   (last recording or clear; a generated version is not undone on its own) and Clear (asks to confirm
   in a small popover, and stays undoable; after a Clear only its Undo remains), on the right Copy
   text and Download .txt (both act on the open version). Icons only below 1024 px, icon and label
   above.

## States
- **Empty**: no text yet; the edited pane teaches the flow in one or two lines, the mic is the obvious
  action.
- **Asking permission / connecting**: "Allow microphone access" hint next to the mic.
- **Recording**: Listening… + timer + live volume, Stop is the mic button (red, large).
- **Forgotten recording** (task 23.7): after 60 s without speech, a "Still recording?" banner with a
  countdown and Keep recording; with no answer or speech in 15 s, it stops like Stop and says so.
- **Processing**: after Stop, "Finishing the text…", mic disabled until done.
- **Error**: inline alert that names the problem and the recovery; text so far is kept.
- **Stopped with text**: actions enabled; a level without a version offers to generate it.
- **Generating a version**: the pane fills recording by recording, with "Writing the <level>
  version…" under it; a failure shows an alert with Try again.

## Layout
- Desktop: header (logo + WriteAloud, no tagline; nav Write / Settings / Help, then a profile button
  that opens a side drawer with the account options for when login exists and the app version), two
  panes side by side, always What you said on the left (secondary, muted, 2/5) and Edited text on the
  right (primary, 3/5), the level tabs right-aligned in the Edited text title row. Bottom dock: slim,
  Undo / Clear on the left, the red mic centred with status and timer, Copy text / Download
  .txt on the right. No footer.
- Phone (< 768 px): tabs "What you said" / "Edited" (same order as desktop), Edited open by default, a dot on the other tab
  when it changes; the level tabs in the Edited pane's title row; dock fixed at the bottom.
- Settings holds the site language and the test-only ASR/LLM selectors and backend status
  (participants never choose models).

## Left out on purpose
- Custom vocabulary ("Words to recognize"): ElevenLabs realtime supports `keyterms` (50 terms, 20 chars
  each, extra cost); recorded as an idea, not built.
- "Show: segment boundaries / notifications": left out; boundaries add noise while speaking.
- Account: the profile drawer is in place, its options disabled until login (task 16).

## Look (João, 2026-12-11)
One look, the one described in `DESIGN.md` ("The Quiet Desk"): the 2026-12-07 draft that followed
the mockup, now trimmed (no tagline, no footer, secondary actions behind one click). The Steno pad
look (2026-12-09, a green page split by one rule; Impeccable's pick, seed:db88e4627a506185) and the
Settings → Appearance selector were removed on 2026-12-11.

## Direction contract
THESIS: A quiet desk with two sheets: what was said on the left, what it became on the right, and
nothing between the person and the text but a red microphone.
FIRST VIEWPORT: White header (blue wave mark, WriteAloud, Write/Settings/Help, profile button);
What you said (muted pane, 2/5) | Edited text (white pane, 3/5, level tabs right in its title row);
slim dock with the red mic centred and "⋯" on the right.
FINISH: unreviewed and undocumented is unfinished; changes end with a review and `DESIGN.md` updated.
