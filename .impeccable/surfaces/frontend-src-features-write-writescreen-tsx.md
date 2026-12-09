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
1. Choose a level (Minimal / Medium / Maximum, one plain sentence each). Default: Medium.
2. Press the microphone (or Alt+R). First time: the browser asks for microphone permission.
3. While recording: the raw transcript fills "What you said" (left) live; "Edited text" (right) is
   re-edited each time the ASR closes a stretch of speech; a muted line under the edited text says the
   new words will be edited after a brief pause. Raw words never appear in the edited pane (João,
   2026-12-07: showing them there made the panes look like they swapped). Level is locked.
4. Stop: one final pass ("Finishing the text…"), then the recording becomes a segment of the document.
5. Recording again **appends a new segment; earlier segments stay fixed** (only the current recording is
   reorganized, even at Maximum).
6. Changing the level while stopped applies to the **next recording**, and offers "Re-edit with
   <level>" for what was already dictated (from the original transcript, undoable). Needs the re-edit
   endpoint (task 27): in the draft the action is shown but not wired.
7. Actions: Undo (last recording, re-edit or clear), Clear (undoable, no confirm dialog), Copy text,
   Download .txt.

## States
- **Empty**: no text yet; the edited pane teaches the flow in one or two lines, the mic is the obvious
  action.
- **Asking permission / connecting**: "Allow microphone access" hint next to the mic.
- **Recording**: Listening… + timer + live volume, Stop is the mic button (red, large).
- **Forgotten recording** (task 23.7): after 60 s without speech, a "Still recording?" banner with a
  countdown and Keep recording; with no answer or speech in 15 s, it stops like Stop and says so.
- **Processing**: after Stop, "Finishing the text…", mic disabled until done.
- **Error**: inline alert that names the problem and the recovery; text so far is kept.
- **Stopped with text**: actions enabled, level change offers re-edit.

## Layout
- Desktop: header (logo + WriteAloud + tagline, nav Write / Settings / Help), level selector, two panes
  side by side, always What you said on the left (secondary, muted, 2/5) and Edited text on the right
  (primary, 3/5). Bottom dock: Undo /
  Clear left, large red mic centered with status and timer, Copy / Download right. Footer with version
  and "AI improves the language. You provide the ideas."
- Phone (< 768 px): tabs "What you said" / "Edited" (same order as desktop), Edited open by default, a dot on the other tab
  when it changes; dock fixed at the bottom.
- Settings holds the test-only ASR/LLM selectors and backend status (participants never choose models).

## Left out on purpose
- Custom vocabulary ("Words to recognize"): ElevenLabs realtime supports `keyterms` (50 terms, 20 chars
  each, extra cost); recorded as an idea, not built.
- "Show: segment boundaries / notifications": left out; boundaries add noise while speaking.
- Avatar: no login yet.

## Looks (João, 2026-12-09)
Two looks, chosen in Settings → Appearance and saved in the browser (`writealoud.look`; `?look=` in
the address wins), applied as `data-look` on `<html>`: **Steno pad** (default, the direction below)
and **Classic** (the 2026-12-07 draft that followed the mockup, kept exactly as it was). A third look,
Montréal Métro (the roll's assignment: a green line with one station per recording), was built, tried
and removed by João the same day in favour of Steno.

## Direction contract
THESIS: The page is a stenographer's notebook: one rule splits it in two, what was said on one side
and what it became on the other, each recording on the same row as its written version. Refuses the
grey SaaS split-pane of two bordered boxes.
OWN-WORLD: Steno pad lending type, palette, density and one move: pale green-tinted paper ground, a
dark green cover band as the header with white type, near-black green ink, one plain dark green rule
running the full height of the page under a double rule at the column heads, no cards or boxes
around the text; Atkinson Hyperlegible Next; the red microphone stays the only red object.
STORY: The person chooses a level, presses the red mic, watches their words land left of the rule and
the written version form on the right, row by row, and leaves with text they recognize as theirs.
FIRST VIEWPORT: Dark green header band (white wave mark, WriteAloud, tagline, Write/Settings/Help
tabs); level selector and its hint across the top; column heads What you said | Edited text over a
double rule; one shared scroll area split 1:1 by the centre rule, one row per recording; dock with
the large red mic centred at the bottom, directly under the rule. Phone: same band, tabs, the rule in
the left margin of the open tab.
FORM: Steno pad, candidate 1 of 7 (Impeccable's pick, chosen by João over the assigned Métro), seed: seed:db88e4627a506185
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
