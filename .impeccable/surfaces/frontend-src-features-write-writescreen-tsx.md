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

## Direction contract
THESIS: A quiet academic writing desk where the spoken draft and the written text sit side by side and
the AI's work is always visible; refuses the chat-bubble transcript and the single "magic" text box.
OWN-WORLD: Cool white paper ground with faintly blue-tinted neutrals, one clear blue for selection and
current state, a large red record button as the only loud object; Atkinson Hyperlegible Next for all
text (legibility for L2 readers), generous line height, thin hairline borders, soft offset shadows only
on the dock.
STORY: The person understands how much the AI may change, speaks, sees their words land on the left and
become clean prose on the right, and leaves with text they recognize as theirs.
FIRST VIEWPORT: Header strip; level selector across the top of the work area; the two panes fill the
middle (edited 3/5, original 2/5); the dock with the red mic centered sits at the bottom edge, always
visible.
FORM: pinned by João's mockup; seed: none (pinned) — "claro, calmo, acadêmico, muito espaço em branco,
um azul de destaque, botão de microfone vermelho grande no centro embaixo".
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict,
DESIGN.md, and every shipping raster carrying its provenance
