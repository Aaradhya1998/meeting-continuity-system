# Design: Meeting Continuity Engine

## Principles

- **Minimal and calm.** Neutral surfaces, one accent color, so decisions and flags stand out.
- **Show the source.** Every claim is one click from its transcript line.
- **Honest by default.** Missing information is marked, never filled in.

## Palette & Tokens

Defined as CSS variables and Tailwind v4 `@theme inline` tokens in `app/globals.css`:

| Tailwind Token | CSS Variable | Hex | Use |
|---|---|---|---|
| `cloud` | `--cloud-white` | `#F3FAFF` | Page background |
| `surface` | `--surface-white` | `#FFFFFF` | Cards, panels, sticky headers |
| `sky` | `--clear-sky` | `#A9D8FF` | Source-line highlight, focus ring |
| `denim` | `--denim-blue` | `#426B8F` | Primary buttons, links, decision tag, Done check |
| `denim-hover` | `--denim-blue-hover` | `#365876` | Primary button hover state |
| `mocha` | `--soft-mocha` | `#967060` | Borders, dividers, icons, large uppercase labels |
| `cocoa` | `--cocoa-brown` | `#4A3028` | Body text, headings |
| `overdue` | `--overdue` | `#B91C1C` | `"Overdue"` label and alert text only |

Accessibility:
- Cloud White on Denim Blue: about 5.3:1 (passes AA normal text).
- Soft Mocha on Cloud White: about 4.1:1. Used for borders, dividers, icons, and uppercase labels, while readable body text uses Cocoa Brown or Denim Blue.

## Typography

- Font: system UI stack (`ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`).
- Body: `15px`, line height `1.6`, Cocoa Brown (`text-cocoa`).
- Headings: semibold, Cocoa Brown. One `h1` per page.
- Transcript text: monospace, `13px`, so line numbers align.

## Layout

- **Global header (`app/layout.tsx`):** App name **Meeting Continuity Engine** linked to `/`, plus **Sign out** when signed in.
- **Max content width:** `960px`, centered, consistent padding (`px-4 py-8 sm:px-6`).
- **Breadcrumbs (`components/Breadcrumbs.tsx`):** Under the header (`Series / <Series Name> / <Meeting or Page>`).
- **Series page (`app/series/[seriesId]/page.tsx`):** Section navigation tabs (**Meetings**, **Carried agenda**, **Brief**), **Catch me up** panel, **Add meeting** form, **Review changes** suggestions, meetings list, **Completed** history, **Members** (organizers only), and **Teams**.
- **Meeting page (`app/series/[seriesId]/meetings/[meetingId]/page.tsx`):** Two columns on wide screens (`lg:grid-cols-2`), stacked on narrow screens (`375px` safe with no horizontal page scroll). Left column: sticky header with **Save transcript** + self-contained scrollable transcript lines (`max-h-[540px]`). Right column: **Extract minutes** + grouped minutes (**Decisions**, **Actions**, **Dissent**, **Deferred**).
- **Agenda & Brief pages:** Dedicated pages at `/series/[seriesId]/agenda` and `/series/[seriesId]/brief`.

## Components

- **`Button` (`components/Button.tsx`):** Shared button supporting `primary`, `secondary`, and `ghost` variants with hover, press, focus, loading, and disabled states.
- **`Breadcrumbs` (`components/Breadcrumbs.tsx`):** Trail links from `Series` down to the active page.
- **`CreateSeriesForm` & `CreateTeamForm`:** Home-page creation cards for new series and teams.
- **`AddMeetingForm`:** Title + `YYYY-MM-DD` date form on the series page.
- **`TranscriptEditor` & `MinutesPanel` (inside `MeetingWorkspace`):** Transcript pasting, numbered line view (`#L{n}`), Clear Sky highlighting, extraction trigger, grouped minute cards, **Superseded** links, and **Source L...** buttons.
- **`AgendaList` (`components/AgendaList.tsx`):** Carried open actions and deferred items with age, owner (`"No owner"` when missing), flags, **Suggested done** + **Confirm**, and **Mark done** in-place status update.
- **`ReconcileReview` (`components/ReconcileReview.tsx`):** **Review changes** cards comparing earlier and later items with **Confirm** and **Dismiss** buttons.
- **`CatchMeUp` (`components/CatchMeUp.tsx`):** **Catch me up** (deterministic) and **Write with AI** (Gemini) plain-prose briefing with source attribution and fallback notice.
- **`MembersPanel`, `TeamMembersPanel`, `SeriesTeamsPanel`:** Role-gated series/team member invite forms and team linking controls.

## Flags and status labels

- **Flags (outlined, Soft Mocha border, Cocoa Brown text):** `Needs owner`, `No due date`, `Unclear`, `Unverified`, `Carried`, `Ambiguous match`.
- **Reconciliation & status labels:** `Superseded` (links to superseding meeting), `Suggested done`, `Possible reversal`, `✓ Done` (Denim Blue check with muted struck-through text, no green), `Overdue` (`#B91C1C` text only on `/brief`).

## Buttons

Implemented in `components/Button.tsx`:
- **Primary** (`bg-denim text-cloud`): **Create series**, **Create team**, **Add meeting**, **Save transcript**, **Extract minutes**, **Catch me up**, **Confirm**, **Add member**, **Link team**, **Sign in**, **Save password**.
- **Secondary** (`bg-surface text-cocoa border-mocha`): **Write with AI**, **Update** (`asOf` form), **Try again**, **Confirm** (on agenda suggested closure), **Send reset link**.
- **Ghost** (`text-denim`): **Source L{from}–{to}**, **Mark done**, **Dismiss**, **Remove**, **Unlink**, **Sign out**.

Reactive states (all variants):
- **Hover:** darker shade, 1px upward lift (`hover:-translate-y-px`), `150ms` ease.
- **Press:** `scale(0.97)` while held.
- **Focus (keyboard):** 2px Clear Sky ring with 2px offset (`ring-2 ring-sky ring-offset-2`).
- **Loading:** label changes (`Saving…`, `Extracting…`, `Writing…`, `Confirming…`, `Creating…`, `Adding…`, `Linking…`, `Unlinking…`, `Removing…`), spinner shown, disabled to prevent double-clicks.
- **Disabled:** `40%` opacity, no hover or press.
- **Done:** **Mark done** updates in place to `✓ Done` without reload.

## Motion

- Transitions `150ms` for hover and press. Nothing longer than `300ms`.
- Respects `prefers-reduced-motion` (`motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100`).
- No decorative animation.

## Empty and error states

- Empty series list: `"No series yet. Create your first one."`
- Empty teams list: `"No teams yet."`
- Empty meetings list: `"No meetings yet. Add your first meeting above."`
- Empty completed list: `"Nothing completed yet."`
- Empty linked teams: `"No teams linked to this series."`
- Empty members: `"No members listed yet."` / `"No members in this team yet."`
- Empty transcript: `"No transcript saved yet. Paste one above and click Save transcript."`
- Empty agenda: `"Nothing carried forward yet."`
- Empty brief sections: `"No recent decisions."`, `"No open actions."`, `"Nothing overdue."`, `"Nothing to resolve."`
- Extraction failed: plain message, **Try again** button, transcript preserved.
- Never show raw error objects or stack traces.

## Accessibility

- All interactive elements reachable by keyboard with visible Clear Sky focus rings.
- Source links are buttons with descriptive `aria-label` (`"Source lines 12 to 14"` / `"Source line 12"`).
- Color is never the only signal: flags and statuses always include text.
