# Data Flow Diagram: Meeting Continuity Engine

## Context (Level 0)

```
            paste transcript,
            mark action done
  [User] ───────────────────────────► [Meeting Continuity Engine]
     ▲                                          │
     │      minutes, agenda, brief,             │ transcript text
     └────────── flags, source links ───────────┤
                                                ▼
                                       [Groq LLM API]
                                  (extraction, returns JSON)
```

External entities: User (browser), Groq LLM API.
Data store: local JSON files (MVP). Supabase Postgres later.

## Level 1 processes

```
 ┌──────────┐   transcript    ┌───────────────┐   numbered lines   ┌──────────────┐
 │  User    │───────────────► │ P1 Ingest     │──────────────────► │ D1 Meetings  │
 └──────────┘                 └───────────────┘                    │ (JSON store) │
                                                                   └──────┬───────┘
                                                                          │
 ┌──────────┐  prompt+lines  ┌───────────────┐  raw JSON   ┌──────────┐    │
 │ Groq API │◄───────────────│ P2 Extract    │◄────────────│ (LLM)    │    │
 │          │───────────────►│ (lib/llm.ts)  │────────────►│          │    │
 └──────────┘                └──────┬────────┘             └──────────┘    │
                                    │ validated items                      │
                                    ▼                                      │
                             ┌───────────────┐  checked items              │
                             │ P3 Verify     │─────────────────────────────┤
                             │ schema + links│   (write minutes)           │
                             └───────────────┘                             ▼
                                                                  ┌──────────────┐
 ┌──────────┐  view request  ┌───────────────┐  read series        │ D1 Meetings  │
 │  User    │───────────────►│ P4 Carry      │◄────────────────────│              │
 │          │◄───────────────│ agenda        │                     └──────────────┘
 │          │  agenda, brief └───────────────┘
 │          │                ┌───────────────┐
 │          │───────────────►│ P5 Brief      │ (reads D1, no LLM)
 │          │◄───────────────│               │
 │          │                └───────────────┘
 │          │  mark done     ┌───────────────┐
 │          │───────────────►│ P6 Status     │──► D1 (update action)
 └──────────┘                └───────────────┘
```

## Process descriptions

| ID | Process | Input | Output | Notes |
|---|---|---|---|---|
| P1 | Ingest | Transcript text | Numbered lines saved on a meeting | Enforce size cap. Strip control characters. |
| P2 | Extract | Numbered lines | Raw JSON from LLM | One call per meeting. Server-side only. |
| P3 | Verify | Raw JSON | Validated items with link status | Zod schema. Retry once on failure. Check each cited line contains the quoted text. |
| P4 | Carry agenda | All meetings in a series | Open items sorted by age | Pure function. Matching rule in `lib/carry.ts`. |
| P5 | Brief | Series record | One-page summary | Pure function. No LLM call. |
| P6 | Status update | Item ID, new status | Updated record | Updates action status. Agenda and brief recompute on read. |

## Data stores

**D1 Meetings (JSON, one file per series)**
- Series: id, name, meetings[]
- Meeting: id, date, title, transcript lines[], extraction result, status
- Items: id, type (decision | action | dissent | deferred), text, owner, due date, source line numbers, link status, flags, status (open | done), first seen meeting

## Trust boundaries

1. **Browser to server:** all input is untrusted. Validate sizes and IDs.
2. **Server to Groq:** only the server holds the API key. Transcript text leaves the machine here, so note this for users.
3. **Groq output to app:** model output is untrusted. Validate with Zod before storing.
4. **Server to disk:** IDs are validated before building file paths.

## Failure paths

- Groq timeout or rate limit: show a message, keep the transcript, allow retry.
- Invalid JSON from model: retry once, then store the meeting with status `extraction_failed`.
- Link check fails: store item with `unverified` flag, still shown.
- Disk write fails: return error, do not partially write (atomic write via temp file and rename).