---
name: WriteAloud
description: You speak. You remain the author.
colors:
  pad-rule-green: "oklch(0.47 0.08 158)"
  deep-rule-green: "oklch(0.38 0.07 160)"
  pale-mint-wash: "oklch(0.925 0.035 152)"
  cover-board-green: "oklch(0.34 0.055 162)"
  record-red: "oklch(0.6 0.215 25)"
  record-red-deep: "oklch(0.53 0.21 25)"
  record-red-text: "oklch(0.5 0.19 25)"
  green-tint-paper: "oklch(0.972 0.014 150)"
  leaf-surface: "oklch(0.985 0.009 150)"
  pressed-paper: "oklch(0.945 0.018 150)"
  faint-ruling: "oklch(0.88 0.022 152)"
  pencil-ruling: "oklch(0.77 0.03 155)"
  green-black-ink: "oklch(0.24 0.03 160)"
  faded-ink: "oklch(0.39 0.03 160)"
  margin-ink: "oklch(0.48 0.03 160)"
  selection-mint: "oklch(0.87 0.06 150)"
  danger-ink: "oklch(0.44 0.15 25)"
  danger-wash: "oklch(0.97 0.018 25)"
  danger-line: "oklch(0.86 0.06 25)"
typography:
  display:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.333
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.4
  title:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.556
  body-written:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.7
  body:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.429
  column-head:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 800
    lineHeight: 1.429
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  gutter: "16px"
  gutter-wide: "24px"
  stack: "20px"
  row: "32px"
  rule-gap: "48px"
components:
  button-record:
    backgroundColor: "{colors.record-red}"
    textColor: "{colors.leaf-surface}"
    rounded: "{rounded.full}"
    size: "64px"
  button-record-hover:
    backgroundColor: "{colors.record-red-deep}"
  button-secondary:
    backgroundColor: "{colors.leaf-surface}"
    textColor: "{colors.green-black-ink}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
  button-secondary-hover:
    backgroundColor: "{colors.pressed-paper}"
  button-primary:
    backgroundColor: "{colors.pad-rule-green}"
    textColor: "{colors.leaf-surface}"
    rounded: "{rounded.xl}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.deep-rule-green}"
  nav-tab:
    textColor: "{colors.leaf-surface}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  nav-tab-current:
    backgroundColor: "{colors.leaf-surface}"
    textColor: "{colors.cover-board-green}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  segmented-track:
    backgroundColor: "{colors.pressed-paper}"
    rounded: "{rounded.xl}"
    padding: "4px"
  segmented-option:
    textColor: "{colors.faded-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "6px 16px"
  segmented-option-selected:
    backgroundColor: "{colors.leaf-surface}"
    textColor: "{colors.deep-rule-green}"
  select:
    backgroundColor: "{colors.leaf-surface}"
    textColor: "{colors.green-black-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  choice-card:
    backgroundColor: "{colors.leaf-surface}"
    rounded: "{rounded.xl}"
    padding: "16px"
  choice-card-selected:
    backgroundColor: "{colors.pale-mint-wash}"
  alert-error:
    backgroundColor: "{colors.danger-wash}"
    textColor: "{colors.danger-ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
---

# Design System: WriteAloud

## Overview

**Creative North Star: "The Stenographer's Pad"**

WriteAloud is a stenographer's notebook. One green rule splits the page in two: what the person said goes on the left, and the written version it became goes on the right, on the same row. Everything else serves that one move. The paper is a pale green tint, the cover is a dark green band across the top, the ink is a near-black green, and nothing wraps the text in boxes or cards. The page *is* the interface.

The tool is used to write, often by people working in their second language, sometimes on a projector in a live demo. So it is calm and legible before it is expressive. Type is Atkinson Hyperlegible Next everywhere, at generous sizes and line heights. The only loud object is the large red microphone at the bottom, sitting right under the rule. While someone speaks, the text arriving on the page is the only motion that matters.

It deliberately rejects the grey SaaS split pane: two bordered boxes side by side, a blue accent, soft card shadows. That was the first draft, and it is still selectable as **Classic** (see Colors → Classic), but it is not the system.

**Key Characteristics:**
- One full-height vertical rule (2px, Pad Rule Green) divides the page, under a double rule at the column heads.
- Each recording is one row: the spoken words line up with the paragraph they produced.
- Flat paper: no cards and no pane shadows. Depth comes only from the header band and the dock's hairline.
- Three inks for three levels of voice: the written text, what was said, and the margin notes.
- Red means recording, and nothing else.

## Colors

A monochrome green stationery palette (paper, ruling, ink and cover board) plus one saturated red reserved for the microphone.

### Primary
- **Pad Rule Green** (`pad-rule-green`): the notebook's ruling. It draws the centre rule, the double rule under the column heads, focus outlines, selected choice-card borders, the dot on a phone tab that has changed, and the fill of the rare primary button ("Keep recording").
- **Deep Rule Green** (`deep-rule-green`): the hover state of anything in Pad Rule Green, and the text color of selected options on a light ground (the chosen level, "Use defaults").
- **Pale Mint Wash** (`pale-mint-wash`): the background of a selected choice card and of the "Still recording?" banner, and the hover wash of text buttons.
- **Cover Board Green** (`cover-board-green`): the header band, the notebook's cover. White type and the white logo sit on it; the current nav tab inverts to a white chip with cover-green text.

### Secondary
- **Record Red** (`record-red`): the microphone button, and only that. **Record Red Deep** (`record-red-deep`) is its hover. **Record Red Text** (`record-red-text`) is the readable red for "Listening" and the live volume bars beside the timer.

### Neutral
- **Green-Tint Paper** (`green-tint-paper`): the page ground, html background included.
- **Leaf Surface** (`leaf-surface`): a sheet lighter than the paper, used for controls that sit on the page: dock buttons, selects, the selected level, cards in Settings.
- **Pressed Paper** (`pressed-paper`): recessed areas, such as the level picker's track, the phone tab bar, the "recording stopped" note and button hovers.
- **Faint Ruling** (`faint-ruling`): hairline borders: the dock's top edge, cards, the level track.
- **Pencil Ruling** (`pencil-ruling`): stronger borders on things you press or type into (dock buttons, selects) and the scrollbar thumb.
- **Green-Black Ink** (`green-black-ink`): the written (edited) text, headings and control labels.
- **Faded Ink** (`faded-ink`): what was said (the raw transcript), secondary copy, hints.
- **Margin Ink** (`margin-ink`): empty-state prompts, live partial words, disabled labels and footnotes such as "Press the microphone to add more".
- **Selection Mint** (`selection-mint`): text selection.
- **Danger Ink / Danger Wash / Danger Line** (`danger-ink`, `danger-wash`, `danger-line`): inline error alerts. They share red's hue but are muted, so an error never reads as "recording".

### Classic (alternate look)
Settings → Appearance also offers **Classic**, the 2026-12-07 draft kept exactly as it was: cool white paper (`oklch(0.982 0.005 250)`), white surfaces and header, blue-tinted inks and one blue accent (`oklch(0.52 0.19 260)`), with the two columns drawn as bordered boxes (16px radius, faint shadow). It uses the same token names with different values (`@theme` in `frontend/src/index.css`; Steno overrides them under `:root[data-look='steno']`). Layout differences live in `TextPanes.tsx` (Classic) and `StenoPanes.tsx` (Steno).

### Named Rules
**The One Red Rule.** Saturated red belongs to recording: the mic, "Listening" and the volume bars. Errors use the muted danger tones; nothing decorative is ever red.

**The Steno First Rule.** New screens are designed in Steno. They must still work in Classic because they share tokens, but they are never designed from it.

## Typography

**Display Font:** Atkinson Hyperlegible Next (with ui-sans-serif, system-ui, sans-serif)
**Body Font:** Atkinson Hyperlegible Next
**Label Font:** Atkinson Hyperlegible Next

**Character:** One family for everything, chosen for legibility for readers of English as a second language: open apertures and unambiguous letterforms (I, l and 1 differ; 0 is slashed). It is self-hosted as a variable font (weights 200–800, with italics), so hierarchy comes from size and weight, not from a second typeface.

### Hierarchy
- **Display** (700, 1.5rem, tight tracking): page titles on Settings and Help.
- **Headline** (800, 1.25rem): the empty-page prompt "Your text will appear here." The wordmark uses 700 at the same size.
- **Title** (600, 1.125rem): section headings in Settings ("Language", "Appearance", "Test services") and Help.
- **Body, written** (400, 1.125rem on phones, 1.25rem from 1024px, line height 1.7, max 68ch): the edited text. It is the largest running text on screen, because it is the product.
- **Body** (400, 1rem, line height 1.625): what was said, help steps and settings copy.
- **Label** (500–600, 0.875rem): buttons, nav, level options, hints, status lines and the footer.
- **Column head** (800, 0.875rem): "What you said" (Faded Ink) and "Edited text" (Green-Black Ink) above the double rule.

### Named Rules
**The Written Text Is Biggest Rule.** On the writing screen, nothing outranks the edited text in size except the empty-state prompt. Labels and chrome stay at 0.875rem.

## Layout

The writing screen is a full-height column: header band, level picker, the pad and the dock. Only the pad scrolls; the dock stays pinned at the bottom and the footer shows only from 1024px.

- **Containers:** the writing screen spans up to 80rem (1280px). Settings and Help are a 48rem reading column. Horizontal gutters are 16px, and 24px from 640px.
- **The pad (desktop, ≥768px):** three columns: what was said, a 3rem gutter carrying the rule, and the edited text, split 1:1. The rule runs the full height of the scroll area, past the end of the text. Rows are separated by 2rem.
- **The pad (phone, <768px):** a tab bar ("What you said" / "Edited", with Edited open by default) and one column. The rule moves into a 1.75rem left margin.
- **Rhythm:** the stack between the level picker, alerts and the pad is 16px, and 20px from 1024px. Paragraphs inside the edited text are 20px apart.
- **Dock:** a three-part grid: Undo and Clear on the left, the mic with its status line centred under the rule, Copy and Download on the right. Dock buttons show only their icons below 1024px.

### Named Rules
**The Same Row Rule.** Each recording is one row. The words someone said always sit at the height of the paragraph they became; nothing reflows one column independently of the other.

## Elevation & Depth

Steno is flat paper. Surfaces do not float: there are no pane shadows (`--shadow-pane: none` in Steno) and no cards around text. Depth is shown by tone and edges instead: the dark cover band above, the pale page, Pressed Paper for recesses, and Faint Ruling hairlines.

### Shadow Vocabulary
- **Dock hairline** (`box-shadow: 0 -1px 0 oklch(0.88 0.022 152)`): the dock's top edge, a ruled line rather than a lift.
- **Record glow** (`box-shadow: 0 6px 18px -6px oklch(0.6 0.215 25 / 0.55)`): under the mic button only. While recording, a soft red ring (4px outline at 25% opacity, 4px offset) and a slow 2s ping are added.

### Named Rules
**The Flat Paper Rule.** Only the microphone casts a shadow. Anything else that seems to need one gets a hairline or a tonal step instead.

## Shapes

Gently rounded controls on square paper. The page, the band and the rule have no corners at all. Controls are softly rounded: 8px for nav tabs, selects and small buttons, 12px for dock buttons, the level track, choice cards and alerts. The record button is a perfect circle. The logo is seven rounded bars (1.5px radius) in a sound-wave silhouette, tallest in the middle.

## Components

### Buttons
Quiet and rounded: thin borders, no fill, so the red mic stays the only object that pulls the eye.
- **Shape:** gently rounded (12px).
- **Secondary (dock: Undo, Clear, Copy text, Download .txt):** Leaf Surface with a Pencil Ruling border, Green-Black Ink label at 0.875rem/500, a 16px icon, 10px by 12–16px padding.
- **Hover / Focus:** the background moves to Pressed Paper and the border darkens to Margin Ink over 150ms. Focus is a 2px Pad Rule Green outline at a 2px offset.
- **Disabled:** Faint Ruling border, Margin Ink label, not-allowed cursor; the background stays unchanged on hover.
- **Primary (rare, e.g. "Keep recording"):** filled Pad Rule Green with white 0.875rem/600 text; hover Deep Rule Green.
- **Text button ("Use defaults", "Discard this recording"):** no border. It is Deep Rule Green or Margin Ink, with a Pale Mint Wash background or an underline on hover.

### Record Button (signature)
A 64px circle (72px from 640px) in Record Red with a white microphone icon, carrying the record glow. Hover deepens it to Record Red Deep; pressing scales it to 95%. While recording, the icon becomes a filled square, and a soft red ring and a 2s ping appear. Under it, a single-line status reads "Start dictating · Alt+R", then "Listening" with the volume bars and timer, then "Finishing the text…".

### Level Picker (segmented control)
"AI changes" followed by a Pressed Paper track (12px radius, 4px padding, Faint Ruling border) holding Minimal / Medium / Maximum. Options are 0.875rem/600 in Faded Ink; the selected one becomes a Leaf Surface chip with Deep Rule Green text. A one-line hint sits to the right. The control is disabled while recording.

### Inputs / Fields
- **Select:** Leaf Surface, Pencil Ruling border, 8px radius, 8px by 12px padding, 1rem text in Green-Black Ink. Its label sits above it at 0.875rem/500.
- **Focus:** the global 2px Pad Rule Green outline.
- **Disabled:** not-allowed cursor, Margin Ink text.

### Choice Cards (Settings → Appearance)
A radio inside a card: Leaf Surface, Faint Ruling border, 12px radius, 16px padding. Hover moves the border to Pencil Ruling. Selected cards get a Pad Rule Green border and a Pale Mint Wash background, and each one shows a tiny drawing of its look.

### Navigation
On the cover band, the three tabs (Write, Settings, Help) are 0.875rem/500 labels with 16px icons, 8px radius and 8px by 12px padding. Inactive tabs are white at 85% opacity, with a 10% white wash on hover. The current tab is a white chip with Cover Board Green text. Focus outlines on the band are white. The same nav stays visible on phones.

### Alerts and Notes
- **Error:** Danger Wash background, Danger Line border, Danger Ink text, 12px radius, 12px by 16px padding, with a 20px alert icon. Placed inline above the pad; the text written so far stays visible.
- **Still recording?:** Pale Mint Wash with a Pencil Ruling border, a countdown and the primary "Keep recording" button.
- **Stopped for silence:** Pressed Paper, Faint Ruling border, Faded Ink text and a mic-off icon.

### The Pad (signature)
Column heads at 0.875rem/800, above a 4px double rule in Pad Rule Green. Below them, one scroll area holds a 2px vertical rule in Pad Rule Green at the centre (or in the left margin on phones), running the full height. What was said is Body in Faded Ink; the edited text is Body, written, in Green-Black Ink. Live words that are not final yet appear in Margin Ink after the final ones. A muted italic line under the edited text says what is happening ("Listening…", "Finishing the text…").

## Do's and Don'ts

### Do:
- **Do** keep one vertical rule (2px, Pad Rule Green) as the only divider between what was said and what was written, running the full height of the page.
- **Do** align each recording's spoken words with its edited paragraph on the same row.
- **Do** set the edited text larger than everything else on the writing screen (1.25rem, line height 1.7, max 68ch from 1024px).
- **Do** use the three inks for three voices: Green-Black for written text, Faded for what was said, Margin for notes and placeholders.
- **Do** keep transitions at 150ms on color only, and honor `prefers-reduced-motion` (every animation and transition is cut to 0.01ms).
- **Do** design new screens in Steno and check them in Classic.

### Don't:
- **Don't** put the text in bordered boxes, cards or panes with shadows. That is the grey SaaS split pane this system replaced.
- **Don't** use saturated red for anything but recording (mic, "Listening", volume bars); errors use the muted danger tones.
- **Don't** add a second typeface; hierarchy comes from Atkinson Hyperlegible Next's size and weight.
- **Don't** show raw, not-yet-edited words in the edited column; they stay on the said side, and the edited side gets the muted "Listening…" line.
- **Don't** add shadows other than the dock hairline and the mic's glow.
