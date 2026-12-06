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

- **Organizer:** creates the series, sets the agenda, wants a clear view of what is stuck.
- **Secretary:** pastes transcripts, checks minutes, resolves flags.
- **Member:** reads minutes, sees their own actions, marks them done.

For the MVP, the app has no login. Roles are a future feature (see below).

## MVP features

### F1. Series and meetings
- Create a series (for example, "Product weekly").
- Add meetings to a series, each with a date and title.

### F2. Transcript ingestion
- Paste a transcript into a meeting.
- Transcript lines are numbered on save.
- Input is capped at a maximum size (set in RULES.md).

### F3. Structured minutes (extraction)
- One LLM call turns the transcript into:
  - **Decisions**: what was agreed, with reasoning if stated.
  - **Actions**: what someone will do, with owner and due date if stated.
  - **Dissent**: recorded disagreement.
  - **Deferred items**: topics postponed to a later meeting.
- Every item carries the transcript line numbers it came from.
- Output is validated against a schema. Invalid output is retried, then reported as a failure.

### F4. Source-line linking
- Each item links to its transcript line.
- Python-free check: the app confirms that the cited line contains the quoted text. If not, the link is marked unverified instead of shown as valid.

### F5. Carried agenda
- Open actions and deferred items from earlier meetings roll into the next meeting's agenda.
- Sorted by age (oldest first).
- Owners shown. Missing owners flagged.
- Matching rule: same owner (or both unassigned) plus similar text. Ambiguous matches are flagged, not merged.

### F6. Pre-meeting brief
- One page per series, generated on demand.
- Contains: recent decisions, open actions, overdue items, and flags to resolve.
- Built from the stored series record, not from a new LLM call.

### F7. Status loop
- Marking an action done updates the agenda and the brief immediately.
- Done items stay visible in minutes history.

### F8. Honest flags
- Missing owner: "Needs owner"
- Missing due date on an action: "No due date"
- Vague decision (no clear outcome): "Unclear"
- Unverified source link: "Unverified"
- Flags are shown for follow-up. The system never guesses a missing value.

## Out of scope for MVP

- Live audio capture and transcription
- Calendar integration
- Slack or email integration
- Login, roles, and permissions (planned: Supabase Auth)
- Supabase persistence (planned, after the JSON version works)
- Edit history and audit log (planned)
- Multi-language transcripts
- Exporting to PDF or Word

## Future roadmap (post-MVP)

1. Supabase persistence, behind the existing store module
2. Supabase Auth with per-series roles (Organizer, Secretary, Member, Viewer), enforced with Row Level Security
3. Audit trail of changes with user and timestamp
4. Export brief and minutes to PDF
5. Calendar-triggered brief delivery

## Success criteria (demo)

- A three-meeting sample series runs end to end without manual edits.
- At least 90% of cited source lines pass verification on the sample.
- Carried items appear in the next agenda with correct owner and age.
- Marking an action done updates agenda and brief without a page reload.
- Unassigned actions and unclear decisions are visibly flagged.

## Non-functional requirements

- Extraction completes within 30 seconds for a 1-hour transcript, or shows a clear timeout message.
- The LLM API key never reaches the browser.
- Transcript text is treated as untrusted input.
- All UI text is rendered as plain text (no raw HTML from model output).