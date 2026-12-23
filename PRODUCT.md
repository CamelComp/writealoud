# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary: university students writing in English as a second language (L2)** at a university in
  Montreal, taking part in a research study. They have ideas they can say faster and more fully
  than they can type in English. They use the tool on a laptop or a phone, often in a quiet room,
  sometimes with background noise. Native languages and proficiency levels are not known yet.
- **Researchers** (the WriteAloud team): they run the study, read what participants produced, and
  compare the three versions of each text (what was said, what the AI made of it, what the person
  edited by hand). They also present the tool as a live demo.

## Product Purpose

The person dictates and watches the spoken words turn into written text while they speak: the raw
transcript appears live, and an AI editor reorganizes it into clean written English at the level of
intervention the person chose. The job is to get ideas onto the page in good written English
**without the AI taking over authorship**. Success is a participant writing a paragraph only by
speaking, without help, and recognizing every idea in it as their own.

## Positioning

Other dictation tools either type exactly what was said or rewrite freely. WriteAloud makes the
amount of AI intervention an explicit, visible choice (three levels), never adds or drops
information, and keeps the original speech side by side with the edited text so the person (and the
research team) can always see what the AI changed. The same text can be read at more than one level
(one tab per level), so the person can compare what each level did to their words.

## Operating Context

- Flow: choose a level → start recording → the transcript appears within about a second → the
  edited text is re-edited each time the speech recognizer closes a stretch of speech (at natural
  pauses), and once more when the person stops.
- **Intervention levels** (values 1, 2, 3; draft pending team validation):
  - **Minimal**: removes fillers and self-corrections, fixes grammar and L2 errors, punctuates;
    keeps the person's sentences and their order.
  - **Medium**: also makes sentences read naturally (split, join, better word choice); keeps the
    order of ideas and paragraphs.
  - **Maximum**: free to reorganize and rewrite like a good editor, without adding or removing
    information.
- The raw transcript is **verbatim** (keeps "uh", repetitions, self-corrections); cleaning is the
  LLM's job, and the before/after is part of what the research studies.
- A document keeps three versions: raw transcript, AI text, and the person's manual edit (no other
  version history).
- The speech recognizer and the editing model are fixed and equal for all participants; with
  accounts on, only the research team can choose them.

## Capabilities and Constraints

- Working today: live dictation over WebSocket, live transcript, incremental re-editing at the 3
  levels, versions of the same text at other levels (`POST /edit`), interface in English, French
  and Portuguese, a test-only provider selector in Settings, listening to the edited text with the
  browser's voice (pause, resume, stop, speed, the sentence being read highlighted), accounts, saved
  documents (create, reopen, rename, delete), export as copy, .txt or .docx.
- In scope, not built yet: manual editing with a way back to the AI version, text styles and formats,
  style from an example text, consent, researcher view with CSV export.
- Audio is never stored.
- Interface language: **English**, with **French** and **Portuguese** selectable in Settings.
- Must work on phones (HTTPS only, after staging) and with keyboard and screen readers.
- Live demo at **CALICO 2027 (March 2027)**: it must hold up on a projector and over an unreliable
  network, with a recorded fallback.
- Undecided: exact export formats, text styles list, TTS voice (the browser's
  English voice for now; a more natural AI voice is an idea for later).

## Brand Commitments

- Name **WriteAloud**, shown with the sound-wave mark and no tagline. The design reference's tagline
  ("You speak. You remain the author.") and footer line were removed from the screens; they may still serve as copy elsewhere (help, demo).
- Binding visual reference: `docs/design/reference/write-mockup.jpeg`. Use it for
  layout, hierarchy and tone (light, calm, academic, plenty of white space, one blue accent, a large
  red microphone button centered at the bottom), not as a pixel copy. Where it conflicts with
  decided product facts (two modes instead of three levels, tabs instead of a split view on desktop,
  custom vocabulary), the product facts win.

## Evidence on Hand

- The design reference mockup above.
- Internal dictation runs reading a test script; no participant data yet.
- No testimonials, user counts or study results exist; never invent them.

## Product Principles

1. **Authorship is visible.** The person can always see what they said next to what the AI wrote,
   and how much the AI was allowed to change.
2. **The person sets the dial.** The level of intervention is chosen up front, explained in plain
   words, and never escalated silently.
3. **Calm while speaking.** Nothing should compete for attention during dictation; the text moving
   is the only motion that matters.
4. **Nothing said is lost.** Errors, lost connections and the session limit keep the text produced
   so far.
5. **Same tool for every participant.** Study conditions (models, defaults) are not user-facing
   choices.

## Accessibility & Inclusion

- WCAG 2.2 AA as the floor: contrast, keyboard-only use (including a keyboard shortcut to start and
  stop recording), visible focus, screen-reader labels and live regions for status changes.
- Plain, short English in every label and message: users are L2 readers.
- Respect reduced-motion preferences; the re-editing text must not jump in a way that disorients.
- Works on small phone screens and on a projector at the conference demo.
