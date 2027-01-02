---
name: WriteAloud
description: Speak, and read it back as written English that is still yours.
colors:
  accent-blue: "oklch(0.52 0.19 260)"
  accent-blue-deep: "oklch(0.45 0.19 262)"
  accent-wash: "oklch(0.955 0.025 258)"
  record-red: "oklch(0.6 0.215 25)"
  record-red-deep: "oklch(0.53 0.21 25)"
  record-red-text: "oklch(0.5 0.19 25)"
  cool-paper: "oklch(0.982 0.005 250)"
  white-surface: "oklch(1 0 0)"
  sunken: "oklch(0.962 0.009 250)"
  hairline: "oklch(0.905 0.013 252)"
  hairline-strong: "oklch(0.82 0.018 252)"
  ink: "oklch(0.25 0.035 258)"
  ink-secondary: "oklch(0.43 0.035 258)"
  ink-muted: "oklch(0.52 0.04 258)"
  selection-blue: "oklch(0.86 0.08 258)"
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
  wordmark:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.025em"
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
  status:
    fontFamily: "Atkinson Hyperlegible Next, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.333
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  pane: "16px"
  full: "9999px"
spacing:
  gutter: "16px"
  gutter-wide: "24px"
  stack: "16px"
  stack-wide: "20px"
  pane-padding: "24px"
  pane-padding-wide: "32px"
components:
  button-record:
    backgroundColor: "{colors.record-red}"
    textColor: "{colors.white-surface}"
    rounded: "{rounded.full}"
    size: "48px"
  button-record-hover:
    backgroundColor: "{colors.record-red-deep}"
  button-primary:
    backgroundColor: "{colors.accent-blue}"
    textColor: "{colors.white-surface}"
    rounded: "{rounded.xl}"
    padding: "8px 16px"
  button-primary-hover:
    backgroundColor: "{colors.accent-blue-deep}"
  button-icon:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.lg}"
    size: "36px"
  button-icon-hover:
    backgroundColor: "{colors.sunken}"
    textColor: "{colors.ink}"
  nav-tab:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  nav-tab-current:
    backgroundColor: "{colors.accent-wash}"
    textColor: "{colors.accent-blue-deep}"
  level-tab:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    padding: "4px 10px"
  level-tab-selected:
    textColor: "{colors.accent-blue-deep}"
  tooltip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white-surface}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
    width: "224px"
  pane:
    backgroundColor: "{colors.white-surface}"
    rounded: "{rounded.pane}"
  pane-muted:
    backgroundColor: "{colors.sunken}"
    rounded: "{rounded.pane}"
  menu:
    backgroundColor: "{colors.white-surface}"
    rounded: "{rounded.xl}"
    padding: "4px"
  drawer:
    backgroundColor: "{colors.white-surface}"
    width: "384px"
  select:
    backgroundColor: "{colors.white-surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  alert-error:
    backgroundColor: "{colors.danger-wash}"
    textColor: "{colors.danger-ink}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
---

# Design System: WriteAloud

## Overview

**Creative North Star: "The Quiet Desk"**

WriteAloud is a calm writing desk with two sheets on it: on the left, what the person said; on the right, the written version it became. The page is a cool, almost white paper; the two sheets are white panes with a hairline edge; the ink is a deep blue-grey. One blue marks what is selected or can be pressed, and one red marks recording. Nothing else competes with the text.

The tool is used to write, often by people working in their second language, sometimes on a projector in a live demo. So it is legible before it is expressive. Type is Atkinson Hyperlegible Next everywhere, at generous sizes and line heights. The loudest object is the red microphone at the bottom centre; everything that is not writing, recording or reading the result is one click away rather than on screen (text actions appear on the dock only once there is text, account options in a side drawer, the level hints in tooltips).

**Key Characteristics:**

- Two panes, always in the same order: What you said (left, muted, 2/5) and Edited text (right, white, 3/5).
- The edited pane carries its versions: one tab per AI level, in its title row, aligned right.
- One blue accent for selection and primary actions; red only for recording.
- A short, quiet chrome: a header with the logo and nav, a slim dock with the mic, no footer.

This replaced the "Steno pad" look (2026-12-09 to 2026-12-11), which split one green page with a rule. It was removed with its look selector; Classic is the only look.

## Colors

A cool blue-grey neutral scale, one saturated blue accent and one red reserved for recording. Tokens live in `@theme` in `frontend/src/index.css`.

### Accent

- **Accent Blue** (`accent-blue`): the selected level tab's underline, focus outlines, the dot on a phone tab that changed, and primary buttons ("Generate … version", "Keep recording").
- **Accent Blue Deep** (`accent-blue-deep`): hover of anything in Accent Blue, and the text of selected things on a light ground (current nav tab, selected level tab).
- **Accent Wash** (`accent-wash`): the current nav tab's chip and the "Still recording?" banner.

### Record

- **Record Red** (`record-red`): the microphone button, and only that. **Record Red Deep** is its hover. **Record Red Text** is the readable red for "Listening" and the live volume bars.

### Neutral

- **Cool Paper** (`cool-paper`): the page ground.
- **White Surface** (`white-surface`): the header, the edited pane, the dock, menus, the profile drawer, selects.
- **Sunken** (`sunken`): the What you said pane (at 60%), the phone tab bar, hover of icon buttons and menu items.
- **Hairline / Hairline Strong** (`hairline`, `hairline-strong`): borders of panes, header, dock and menus; stronger on things you type into.
- **Ink** (`ink`): the edited text, headings, labels; also the tooltip background.
- **Ink Secondary** (`ink-secondary`): what was said, pane titles, nav, hints.
- **Ink Muted** (`ink-muted`): placeholders, live notes ("Listening…", "Writing the Maximum version…"), levels without a version yet, disabled items, the version line in the profile drawer.
- **Danger Ink / Wash / Line**: inline error alerts. Same hue as red but muted, so an error never reads as "recording".

### Named Rules

**The One Red Rule.** Saturated red belongs to recording: the mic, "Listening" and the volume bars. Errors use the muted danger tones; nothing decorative is red.

**The One Blue Rule.** Blue means "selected" or "the thing to press". It is never decoration.

## Typography

**Font:** Atkinson Hyperlegible Next (with ui-sans-serif, system-ui, sans-serif), self-hosted as a variable font (200–800, with italics). One family for everything, chosen for second-language readers: open apertures, unambiguous letterforms. Hierarchy comes from size and weight.

### Hierarchy

- **Display** (700, 1.5rem, tight tracking): page titles on Settings.
- **Wordmark** (700, 1.25rem, line height 1): "WriteAloud" in the header, vertically centred on the logo mark. No tagline.
- **Title** (600, 1.125rem): section headings in Settings; the "There is no … version yet" prompt.
- **Body, written** (400, 1.125rem on phones, 1.25rem from 1024px, line height 1.7, max 68ch): the edited text. It is the largest running text on screen, because it is the product.
- **Body** (400, 1rem): what was said, settings copy.
- **Label** (500–600, 0.875rem): pane titles, level tabs, nav, buttons, menu items, hints.
- **Status** (400, 0.75rem): the line under the mic ("Start dictating · Alt+R", "Listening 00:12") and the copy notice.

### Named Rules

**The Written Text Is Biggest Rule.** On the writing screen nothing outranks the edited text in size except the empty-state prompt.

## Layout

The writing screen is a full-height column: header, optional alerts, the two panes, and the dock. Only the panes scroll; the dock stays pinned.

- **Containers:** up to 80rem (1280px) wide. Settings is a 48rem reading column. Gutters 16px, 24px from 640px.
- **Header:** logo + wordmark on the left; nav (Write, Settings) and, after a hairline divider, the profile button on the right.
- **Panes (≥768px):** a 5-column grid, What you said spanning 2 and Edited text 3, 20px apart. Each pane has a title row (title left; in the edited pane, the level tabs right) and its own scroll area.
- **Phone (<768px):** a tab bar "What you said" / "Edited" (Edited open by default, a dot on the other tab when it changes) and one pane. The level tabs sit in the edited pane's title row.
- **Dock:** a slim three-part grid: Undo and Clear left, the mic with its status centred, the copy notice, Listen, Copy and Download right; the sides stay empty until there is text. While the text is read aloud, the player is a slim row on top of the dock.
- **No footer.** The app version is at the bottom of the profile drawer.

## Elevation & Depth

Mostly flat. Panes have a hairline border and, for the edited pane, a 1px soft shadow (`--shadow-pane`). The dock has a hairline plus a soft upward shadow (`--shadow-dock`). Floating things (menu, tooltip, drawer) use a standard large shadow. The mic carries a red glow (`--shadow-record`); while recording it adds a soft ring and a slow 2s ping.

## Shapes

Panes 16px; dock-level controls, menus, alerts and primary buttons 12px; nav tabs, icon buttons, menu items and tooltips 8px; level tabs 6px on top only, so the selected tab's underline stays straight. The mic and the profile button are circles. The logo is seven rounded bars in a sound-wave silhouette.

## Components

### Record Button (signature)

A 48px circle (56px from 640px) in Record Red with a white microphone icon and the red glow. Hover deepens it; pressing scales it to 95%. While recording, the icon becomes a filled square with a ring and a ping, and "Discard this recording" appears under the status line.

### Level Tabs and Versions (signature)

Minimal / Medium / Maximum as tabs in the Edited text title row, aligned right; never two tabs of the same level. The selected tab has Accent Blue Deep text and a straight 2px Accent Blue underline. Each tab's one-line hint is a dark tooltip below it, on hover and on keyboard focus.

- **Before any text:** the tabs choose the level of the recording.
- **With text:** each tab is a version of the whole text at that level. A level without a version shows a "+" in Ink Muted; opening it shows "There is no … version yet." and a primary "Generate … version" button. Generating fills the pane recording by recording, with "Writing the … version…" under it.
- **Recording again:** uses the open tab's level, and the new recording is then edited at every other level the person has, so the versions stay complete and comparable.
- **Locked while recording.**

### Dock Menu ("⋯")

A 36px icon button that opens a menu upward: Undo, Clear, Copy text, Download .txt (they act on the open version). Arrow keys move between items; Esc or a click outside closes it. "Copied" appears next to the button for two seconds.

### Listen (read-aloud)

"Listen" (a speaker icon) sits on the dock's right with Copy and Download, disabled while recording or while the open version is being written. Pressing it reads the open version aloud and opens the player, a slim row on top of the dock separated by a hairline: "Reading aloud" (or "Paused") in Ink, "Sentence 2 of 7" in Ink Secondary (just "2/7" on phones), then Pause/Resume, Stop reading and a Speed select (0.75×, 1×, 1.25×, 1.5×). The focus moves to Pause when it opens and back to Listen when it closes. The sentence being read is marked in the edited text with an Accent Wash background and a 2px Accent Blue underline (not by color alone), and is kept in view (smooth scroll unless reduced motion is on). A voice failure is an inline error alert with Close.

### Profile Drawer

The profile button (a user-circle icon) opens a modal side drawer from the right (384px, full height, dimmed backdrop). It holds the account area: for a guest, "You are not signed in.", a note that nothing is saved, Sign in and Create account; signed in, the email, My documents and Sign out, which asks first when something is not saved. On a site without sign-in the options are disabled. The version line ("WriteAloud v0.1.0") is at the bottom. Esc, the close button or a click on the backdrop closes it.

### Saved Documents

With an account, the writing screen has a bar above the panes: the title, editable in place, and at the right whether the text is saved ("Saving…", "Saved", or a red note with a way out). When saving has to stop, a red alert says why and offers one action; the text always stays. Documents (in the nav, icons only on a phone once signed in) is a centred column of white cards: title, last change, number of recordings, two lines of preview, rename and delete. Deleting asks inside the card, with the focus on Cancel.

### Account Screens

Sign in, Create account, Forgot your password and New password share one centred white card (16px radius, hairline, pane shadow, max 384px): title, one line of context, the fields, a full-width primary button and the links to the other screens. "Continue without an account" sits under the card. Problems use the Error alert at the top of the form. When the next step is in the person's email, the card says so instead of showing the form.

### Research Area

For the research team only (`#/staff`): the wide container (80rem), with its tabs in the header, where the others have Write and Documents: Overview, Participants, Documents, Costs and Team, icons only below 1024px. A tab with more than one part (Participants: People, Groups; Documents: Active, Deleted; Costs: Summary, Day by day) switches between them with small chips at the top of the page, and "Export" on the study's tabs opens a side drawer with the files for the filters of that page. The summary of Costs has the totals and the chart of both kinds of service, then one table by service with chips for Speech recognition and Text editing: a line for each provider and model, a pill beside the name for what participants get ("Default", Accent Wash) or for one switched off ("Disabled", Sunken with Ink Secondary), a total, and how much of the service's free allowance is used. What a number leaves out is a dark tooltip on it, on hover, focus and touch, marked by a dotted underline. Day by day is the same table for each day, in pages. Team is one list of members and pending invitations, with a search, filters and sortable columns; inviting and editing someone happen in a centred dialog (16px radius, max 512px). It is a place of work: tables, 0.875rem text in dense rows, hairlines instead of cards. The team's role shows under their email in the profile drawer, with what it lets them do. Anyone else who opens the address gets a plain "This page is not available".

### Navigation

Nav tabs are 0.875rem/500 labels with 16px icons, 8px radius. Inactive in Ink Secondary with a Sunken hover; the current one is an Accent Wash chip with Accent Blue Deep text.

### Alerts

Inline above the panes; the text so far stays visible.

- **Error:** Danger Wash, Danger Line border, Danger Ink, 12px radius, alert icon. A failed version shows "Try again".
- **Still recording?:** Accent Wash, a countdown and the primary "Keep recording".
- **Stopped for silence:** Sunken, Hairline border, a mic-off icon.

### Inputs

Selects are white with a Hairline Strong border, 8px radius; focus is the global 2px Accent Blue outline at a 2px offset.

## Do's and Don'ts

### Do:

- **Do** keep What you said on the left and Edited text on the right, at every size.
- **Do** keep the edited text the largest running text (1.25rem, line height 1.7, max 68ch from 1024px).
- **Do** put secondary actions behind one click (menu, drawer, tooltip) rather than adding buttons around the text.
- **Do** keep transitions at 150ms on color and opacity only, and honor `prefers-reduced-motion`.

### Don't:

- **Don't** use saturated red for anything but recording.
- **Don't** add a second typeface or a second accent color.
- **Don't** show raw, not-yet-edited words in the edited pane; the muted "Listening…" line says they are coming.
- **Don't** add a footer or tagline back; the header and the dock are the whole chrome.
