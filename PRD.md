# Product Requirements: Meeting Continuity Engine

## Problem

Recurring meetings don't connect. Decisions get revisited because the reasoning is lost. Action items are dropped between meetings. Every meeting starts with ten minutes of catching up. Existing tools summarize one meeting at a time, so the context that matters most (what was decided and what is still open) disappears at each handoff.

## Goal

Make a series of meetings continuous. Each meeting should start with a clear picture of what was decided, what is open, and what is overdue, and every claim should be checkable against the transcript.

## Target users

- Product and project teams with recurring standups or reviews
- Operations and leadership teams
- Board and committee secretaries
- NGOs and public bodies that must keep formal records

## Personas

- **Organizer:** creates series and teams, links teams to series, manages members, reviews changes, and tracks what is stuck.
- **Secretary:** adds meetings, pastes transcripts, extracts minutes, confirms reconciliation suggestions, and updates item statuses.
- **Member:** views minutes, agendas, briefs, and briefings, and marks open actions done.
- **Viewer:** read-only access to minutes, agendas, briefs, and briefings for their series.

## Built features

### F1. Series and meetings
- Create a series (creator becomes `organizer`).
- Add meetings to a series, each with a `YYYY-MM-DD` date and title.

### F2. Transcript ingestion
- Paste a transcript into a meeting (`PUT /api/series/[seriesId]/meetings/[meetingId]/transcript`).
- Transcript lines are normalized (control characters stripped except `\n` and `\t`) and numbered from 1 on save.
- Input is capped at 200,000 characters (`413` if exceeded).

### F3. Structured minutes (extraction)
- One server-side Groq call (`openai/gpt-oss-20b`, JSON mode, 60s timeout) turns the transcript into **Decisions**, **Actions**, **Dissent**, and **Deferred** items.
- Every item carries the transcript `sourceLines` it came from.
- Output is validated with Zod (`lib/extract.ts`), retried once on parse/validation failure, and marked `extraction_failed` on final failure while keeping the transcript.
- Duplicate `action` and `deferred` items within a single meeting (same owner and `>= 60%` text similarity) are collapsed via `dedupeWithinMeeting` with merged `sourceLines`.

### F4. Source-line linking & date grounding
- Each item links to its transcript line(s) and highlights them on click (`Source L{from}–{to}`).
- Out-of-range line numbers are stripped; if no in-range line remains, original numbers are kept and `linkStatus` is set to `"unverified"`.
- In-range lines are checked for 60% significant-word overlap (or at least one 4+ letter word for `dissent`); mismatches set `linkStatus: "unverified"`.
- `dueDate` is allowed only on `action` items and only when the cited line states a complete calendar date; weekdays and relative phrases stay `null`.

### F5. Carried agenda
- Open `action` and `deferred` items from all meetings roll into the series's **Carried agenda** (`lib/carry.ts`), sorted oldest first, with age in days and a `"Carried"` flag for items from earlier meetings.
- Matching rule across meetings: same owner (or both unassigned) plus `>= 60%` similarity; ambiguous matches are flagged `"Ambiguous match"` and never merged.

### F6. Pre-meeting brief
- One page per series (`/series/[seriesId]/brief`), built on demand from stored data with no LLM call (`lib/brief.ts`).
- Contains **Recent decisions** (last two meetings), **Open actions**, **Overdue** (due before the `asOf` date, defaulting to latest meeting date and overridable via `?asOf=YYYY-MM-DD`), and **Flags to resolve**.

### F7. Status loop & Completed history
- Marking an item done (`PATCH /api/series/[seriesId]/items/[itemId]`) updates the agenda in place without a reload and moves the item to the **Completed** section on the series page.

### F8. Honest flags
- `"Needs owner"` (action items without an owner)
- `"No due date"` (action items without a `dueDate`)
- `"Unclear"` (action or deferred items containing none of the defined action verbs; never applied to dissent)
- `"Unverified"` (source line check failed)
- `"Carried"` (open item from an earlier meeting)
- `"Ambiguous match"` (multiple potential duplicates across meetings)

### F9. Reconciliation (`lib/reconcile.ts`)
- Surfaces candidate decision reversals (`findReversals`, using subject words, value words including numbers/weekdays/time-of-day, and opposing signals including `"instead of"`) and suggested action closures (`findSuggestedClosures`) under **Review changes** on the series page and **Suggested done** on the agenda.
- Human confirmation (`POST /api/series/[seriesId]/reconcile/confirm`) applies one change at a time (`supersededBy`/`supersededMeetingId` or `status: "done"`). **Dismiss** hides a suggestion for the current session only.

### F10. Teams (`lib/access.ts`, `/teams/[teamId]`)
- Users can create teams, manage team members (team organizers only; last organizer cannot be removed or demoted), and series organizers can link/unlink teams to a series with a specific role.
- Effective role on a series is the highest rank across direct series membership and linked teams (`viewer < member < secretary < organizer`).

### F11. Login and roles (`lib/auth.ts`, `lib/auth-admin.ts`, `proxy.ts`)
- Password-only sign-in via Supabase Auth (`/login`), forgot-password reset email, and `/set-password` for invited/reset users.
- No public sign-up; accounts are created via organizer invite (`inviteOrFindUser`) or Supabase dashboard.
- Non-members receive `404` on series and teams (never `403`, preventing ID enumeration); signed-out API calls receive `401`; signed-out pages redirect to `/login`.

### F12. Storage backends (`lib/store.ts`)
- Local atomic JSON store (`lib/store-json.ts`, `data/store.json`) by default.
- Supabase Postgres (`lib/store-supabase.ts`) when `STORE_BACKEND=supabase`, across `series`, `meetings`, `items`, `series_members`, `teams`, `team_members`, and `series_team_links` with RLS enabled and no public policies.

### F13. Catch me up briefing (`lib/briefing-facts.ts`, `lib/briefing.ts`)
- Plain-prose briefing on the series page: deterministic version built from stored facts (current decisions, superseded decisions, grouped open items, flag count) plus an optional **Write with AI** mode using Gemini (`gemini-3.5-flash-lite`) validated against the facts, falling back to deterministic on any error or validation failure.

## Out of scope for MVP

- Live audio capture and transcription
- Calendar integration
- Slack or email delivery of briefs
- Exporting to PDF or Word
- Multi-language transcripts
- Edit history and audit log

## Known gaps

- No rate limiting on login, extraction, or briefing endpoints.
- Last-writer-wins on saves, with no `updated_at` conflict check.
- Heuristic reconciliation can produce false positives (for example, `"revert"` with the same value may pair) and does not merge every paraphrased duplicate across meetings.
- No deployment yet (Vercel is not set up).

## Roadmap (remaining)

1. Rate limiting on auth, extraction, and briefing routes
2. Optimistic concurrency control (`updated_at` check on writes)
3. Deployment to Vercel with production environment variables
4. Automated unit/integration tests for `lib/store-supabase.ts` row assembly and `lib/llm.ts` HTTP/timeout paths
5. Audit trail of changes with user and timestamp
6. Custom SMTP for reliable invite and password-reset email delivery
7. Calendar-triggered brief delivery

## Success criteria

- **Verified by unit tests (`94` tests across `15` Vitest files):** ID validation, transcript normalization and cap, extraction schema/retry/verification/date-grounding/dedupe/flags, carry-forward matching/agenda/completed, reconciliation reversals/closures/confirmation, brief & `asOf` overdue logic, Catch me up facts/rendering/validation/fallback, role permission matrix, effective team roles, invite error handling, and route 401/403/404/409 enforcement.
- **Verified manually (or pending final live run):** End-to-end 3-meeting demo flow (`samples/meeting-1.txt`–`3.txt`), live browser click-through of `Mark done`, `?asOf=2026-12-06`, **Catch me up**, and `scripts/seed-demo.ps1` end-to-end execution against Supabase.

## Non-functional requirements

- Extraction completes within 60 seconds (Groq `AbortController` timeout), or shows a plain error while keeping the transcript.
- Gemini briefing times out after 30 seconds and falls back cleanly to the deterministic briefing.
- Secret scope: `GROQ_API_KEY` and `GEMINI_API_KEY` are read only inside function bodies in `lib/llm.ts`; `SUPABASE_SERVICE_ROLE_KEY` is read only inside function bodies in `lib/store-supabase.ts` and `lib/auth-admin.ts`; no secrets use `NEXT_PUBLIC_`.
- Non-members receive `404` on series and team endpoints/pages so IDs never leak.
- Transcript text is treated as untrusted input, and all UI text is rendered as plain text (never `dangerouslySetInnerHTML`).
