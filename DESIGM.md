# Design: Meeting Continuity Engine

## Principles

- **Minimal and calm.** Neutral surfaces, one accent color, so decisions and flags stand out.
- **Show the source.** Every claim is one click from its transcript line.
- **Honest by default.** Missing information is marked, never filled in.

## Palette

| Token | Hex | Use |
|---|---|---|
| `cloud-white` | `#F3FAFF` | Page background |
| `clear-sky` | `#A9D8FF` | Source-line highlight, selected row, focus ring |
| `denim-blue` | `#426B8F` | Primary buttons, links, decision tag |
| `soft-mocha` | `#967060` | Borders, dividers, icons, secondary labels |
| `cocoa-brown` | `#4A3028` | Body text, headings, dark surfaces |
| `overdue` | `#B91C1C` | Overdue label and count only |

Accessibility:
- Cloud White on Denim Blue: about 5.3:1 (passes AA normal text).
- Soft Mocha on Cloud White: about 4.1:1. Use only for borders, icons, and large labels, not body text.

## Typography

- Font: system UI stack (`ui-sans-serif, system-ui`). Keep it simple.
- Body: 15px, line height 1.6, Cocoa Brown.
- Headings: semibold, Cocoa Brown. No more than three sizes on one page.
- Transcript text: monospace, 13px, so line numbers align.

## Layout

- Max content width: 960px, centered.
- Series page: list of meetings on the left, selected meeting on the right on wide screens; stacked on mobile.
- Minutes view: sections in order (Decisions, Actions, Dissent, Deferred). Each item shows its text, owner, due date, flags, and a source link.
- Agenda and brief: separate pages, reachable from the series page.

## Components

**Item row (minutes, agenda)**
- Type tag (Decision in Denim Blue text, Action in Cocoa Brown text).
- Text, owner, due date.
- Flags as small outlined labels (Soft Mocha border).
- "Source L12–14" as a ghost button. Click highlights the lines in the transcript.

**Transcript view**
- Numbered lines in monospace.
- Highlighted lines use Clear Sky background.
- Linked lines are scrolled into view on first click.

**Flags**
- "Needs owner", "No due date", "Unclear", "Unverified".
- Outlined, Soft Mocha border, Cocoa Brown text.
- Only "Overdue" uses the red overdue color.

**Status**
- Done: Denim Blue check icon with muted text. No green.
- Open: no icon.

## Buttons

Three variants:
- **Primary** (Denim Blue background, Cloud White text): "Extract minutes", "Save", "Create series".
- **Secondary** (Cloud White background, Cocoa Brown text, Soft Mocha border): "Edit", "Carry forward", "Generate brief".
- **Ghost** (Denim Blue text, no background): "View source", "Dismiss", "Mark done".

Reactive states (all variants):
- **Hover:** one shade darker, lift 1px. 150ms ease.
- **Press:** scale 0.97 while held.
- **Focus (keyboard):** 2px Clear Sky ring with 2px offset. Never remove.
- **Loading:** label changes ("Extracting…"), spinner shown, disabled. Cannot be clicked twice.
- **Disabled:** 40% opacity, no hover, no press.
- **Done (for "Mark done"):** label changes to "Done" with check, updates in place without reload.

## Motion

- Transitions 150ms for hover and press. Nothing longer than 300ms.
- Respect `prefers-reduced-motion`: disable lift and scale.
- No decorative animation.

## Empty and error states

- Empty series: one sentence and one primary button ("Add first meeting").
- Empty agenda: "Nothing carried forward yet."
- Extraction failed: plain message, "Try again" button, transcript kept.
- Never show raw error objects or stack traces.

## Accessibility

- All interactive elements reachable by keyboard.
- Source links are buttons or links with descriptive text ("Source lines 12 to 14").
- Color is never the only signal: flags always include text.