# Data Flow Diagram: Meeting Continuity Engine

## Context (Level 0)

```
  sign in, paste transcript,
  confirm changes, mark done          cookies / session
  [Browser] ◄──────────────────────► [proxy.ts] ◄────────────► [Supabase Auth]
      │                                  │                     (password login,
      │  HTML, JSON, plain-text          ▼                      invites, reset)
      └──────────────────────────► [Next.js Server]
                                   (Server Components +
                                    Route Handlers + Actions)
                                     │       │       │
                     read/write      │       │       │  facts + prompt
                     (service role)  ▼       │       ▼
                          [Supabase Postgres] │   [Gemini API]
                          (or data/store.json)│   (optional Catch me up)
                                              │
                                              ▼  prompt + lines
                                         [Groq LLM API]
                                         (extraction, returns JSON)
```

External entities: User (Browser), Supabase Auth, Supabase Postgres (or local JSON store `data/store.json`), Groq LLM API, Gemini API.

## Level 1 processes

```
 ┌──────────┐   credentials    ┌────────────────┐  cookies   ┌───────────────┐
 │ Browser  │─────────────────►│ P0 Auth/Proxy  │◄──────────►│ Supabase Auth │
 └────┬─────┘                  │ (proxy.ts,     │            └───────────────┘
      │                        │  app/login)    │
      │ request + session      └───────┬────────┘
      ▼                                ▼
 ┌─────────────────────────────────────────────────────────────────────────┐
 │ P0b Access Check (lib/auth.ts, lib/access.ts)                           │
 │  401 if no session -> 404 if non-member -> 403 if role lacks action     │
 └────┬──────────┬──────────┬──────────┬──────────┬──────────┬─────────────┘
      │          │          │          │          │          │
      ▼          │          │          │          │          ▼
 ┌──────────┐    │          │          │          │    ┌───────────────────┐
 │ P1 Ingest│    │          │          │          │    │ P9 Teams/Members  │
 │ lib/text │    │          │          │          │    │ lib/auth-admin.ts │
 └────┬─────┘    │          │          │          │    └─────────┬─────────┘
      │          ▼          │          │          │              │
      │   ┌──────────────┐  │          │          │              │
      │   │ P2 Extract   │  │          │          │              │
      │   │ Groq(lib/llm)│  │          │          │              │
      │   └──────┬───────┘  │          │          │              │
      │          ▼          │          │          │              │
      │   ┌──────────────┐  │          │          │              │
      │   │ P3 Verify,   │  │          │          │              │
      │   │ Dedupe, Flag │  │          │          │              │
      │   │ (lib/extract)│  │          │          │              │
      │   └──────┬───────┘  │          │          │              │
      │          │          ▼          ▼          ▼              ▼
      │          │   ┌───────────┐ ┌───────┐ ┌───────────┐ ┌───────────────┐
      │          │   │ P4 Carry  │ │P5 Brie│ │P6 Reconcil│ │ D1 Store      │
      └──────────┴──►│ & Status  │ │& Brief│ │& Confirm  │◄│ (lib/store.ts)│
                     │ lib/carry │ │ing    │ │lib/recon. │ │ JSON/Supabase │
                     └───────────┘ └───────┘ └───────────┘ └───────────────┘
                                       │
                                       ▼ (optional mode=ai)
                                ┌──────────────┐
                                │ P8 CatchUp   │
                                │ Gemini + val │
                                └──────────────┘
```

## Process descriptions

| ID | Process | Input | Output | Notes |
|---|---|---|---|---|
| P0 | Sign in & session | Email/password or reset code | Session cookies | `proxy.ts` refreshes cookies and redirects pages to `/login`. `/set-password` updates password. |
| P0b | Access check | `seriesId`/`teamId`, `action`, cookie | Effective role (`401`/`404`/`403`) | `requireAccess` loads series + teams and computes `effectiveRole` via `lib/access.ts`. |
| P1 | Ingest | Raw transcript text | 1-based `TranscriptLine[]` | `lib/text.ts` enforces 200,000-char cap (`413`) and strips control chars except `\n`, `\t`. |
| P2 | Extract | Numbered transcript lines | Raw JSON from Groq | Server-only via `extractJson` (`lib/llm.ts`, 60s timeout). One retry on parse/schema failure. |
| P3 | Verify, dedupe, flag | Raw extracted items + lines | Verified, deduped, flagged items | Strips out-of-range lines, checks 60% overlap (1+ word for dissent), grounds calendar dates, dedupes actions/deferred within meeting (`dedupeWithinMeeting`), applies flags. |
| P4 | Carry agenda & status | Series record / `itemId` | `AgendaEntry[]` / `CompletedEntry[]` | Pure functions in `lib/carry.ts`. `PATCH` marks item `done` or `open`. |
| P5 | Pre-meeting brief | Series record + optional `asOf` | 4-section brief | Pure function `buildBrief` in `lib/brief.ts` (no LLM). |
| P6 | Reconcile & confirm | Series record / confirm payload | Candidate reversals & closures | `findReversals` and `findSuggestedClosures` in `lib/reconcile.ts`; human confirm writes via `applyReconciliationToStore`. |
| P8 | Catch me up | Series record + `mode` | Plain-prose briefing + `source` | `buildBriefingFacts` + `renderDeterministicBriefing`; optional `mode=ai` calls `generateGeminiText` + `validateBriefingOutput`, falling back to deterministic. |
| P9 | Members & teams | Email, role, team ID | Updated members / team links | Organizer-only. New emails invited via `inviteOrFindUser` (`lib/auth-admin.ts`). |

## Data stores

Both backends are accessed strictly through `lib/store.ts` (`STORE_BACKEND=supabase` selects `lib/store-supabase.ts`; default selects `lib/store-json.ts` at `data/store.json`).

| Concept | Supabase Postgres table (RLS enabled, no policies) | JSON store (`data/store.json`) |
|---|---|---|
| Root | Database schema (`schema.sql`, `auth-schema.sql`, `teams-schema.sql`) | `{ schemaVersion: 1, series: [], teams: [] }` |
| Series | `series (id, name, created_at, updated_at)` | `series[]` |
| Meetings | `meetings (id, series_id, title, date, status, transcript_lines, ...)` | `series[].meetings[]` |
| Items | `items (id, meeting_id, type, text, owner, due_date, source_lines, link_status, flags, status, first_seen_meeting_id, superseded_by, superseded_meeting_id, suggested_done_by)` | `series[].meetings[].items[]` |
| Series members | `series_members (series_id, email, role)` | `series[].members[]` |
| Teams | `teams (id, name, created_at, updated_at)` | `teams[]` |
| Team members | `team_members (team_id, email, role)` | `teams[].members[]` |
| Series team links | `series_team_links (series_id, team_id, role)` | `series[].teamLinks[]` |

## Trust boundaries

1. **Browser to server:** All inputs (IDs, query params, transcripts, bodies) are untrusted. Validate IDs with `lib/ids.ts`, bodies with Zod, and sessions/roles on the server.
2. **Server to Groq (`lib/llm.ts`):** Only server code reads `GROQ_API_KEY`. Transcript text leaves the machine here.
3. **Server to Gemini (`lib/llm.ts`):** Only server code reads `GEMINI_API_KEY`. Briefing facts leave the machine only when the user clicks **Write with AI**.
4. **Server to Supabase:** `SUPABASE_SERVICE_ROLE_KEY` is read only inside `lib/store-supabase.ts` (data sync) and `lib/auth-admin.ts` (user invites). The browser never connects to Postgres or holds the service role key.
5. **Model output to app:** Both Groq JSON output (`parseModelOutput` + `verifyItems`) and Gemini prose output (`validateBriefingOutput`) are untrusted and validated before storing or returning.

## Failure paths

- **Groq timeout or HTTP error:** Logged by category (`[extract] groq_timeout`, `[extract] groq_http_<status>`), retried once on parse/validation error, then stored as `extraction_failed` while keeping the transcript.
- **Gemini failure or validation rejection:** `GET /api/series/[seriesId]/briefing?mode=ai` returns HTTP `200` with the deterministic briefing, `source: "deterministic"`, and `fallbackReason` (`"llm_unavailable"` or `"validation_failed"`).
- **Supabase read error or missing table:** Store returns `{ ok: false, error: { code: "READ_ERROR", ... } }` (for example, if `supabase/teams-schema.sql` has not been applied). On the home page (`app/page.tsx`), this logs `[home] series_load_failed` / `[home] teams_load_failed` and displays `"Could not load workspace data. Please try again."` without raw errors.
- **Disk write failure (JSON store):** Atomic write via temp file + rename returns `WRITE_ERROR` without corrupting `data/store.json`.
