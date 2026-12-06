# Meeting Continuity Engine

Meetings don't connect. This app treats recurring meetings as one connected series. It turns each transcript into structured minutes, carries open items into the next agenda, surfaces decision reversals and completion suggestions for human review, generates a one-page pre-meeting brief and a plain-prose "Catch me up" briefing, and enforces per-series and per-team roles.

## Status

MVP (Parts 1–5 and UI/extraction polish), Level 1 (Reconciliation), Level 2a (Supabase storage), Catch me up briefing, Level 3 (Password login and roles), Teams, and Vercel deployment (`maxDuration = 60` on LLM routes) are complete.

## Live demo

- **Live app:** https://meeting-continuity-system.vercel.app
- **Deployment:** Deployed on Vercel from the `main` branch of this repository.
- **Access:** Sign-in is by invitation only (no public sign-up). Judges can review the source code in this repository without signing in.

## Stack

- Next.js 16 (App Router) + TypeScript (strict mode)
- Tailwind CSS
- Zod for API and LLM output validation
- Local JSON file store (`data/store.json`, default) or Supabase Postgres (`STORE_BACKEND=supabase`)
- Supabase Auth (`@supabase/ssr` and `@supabase/supabase-js`) with `proxy.ts` session handling
- Groq API (`openai/gpt-oss-20b`) behind `lib/llm.ts` for transcript extraction
- Gemini API (`gemini-3.5-flash-lite`) behind `lib/llm.ts` for optional "Catch me up" prose
- Vitest for unit and route tests

## Quick start

1. Install Node.js LTS. Check with `node -v`.
2. Copy `.env.example` to `.env.local` and set the environment variables listed in [Environment](#environment).
3. If using Supabase Auth or `STORE_BACKEND=supabase`, complete [Supabase setup](#supabase-setup).
4. Install and run:

```bash
npm install
npm run dev
```

5. Open `http://localhost:3000`.

## Environment

| Variable | Required | Where it's used |
|---|---|---|
| `GROQ_API_KEY` | Yes (for extraction) | Server-side only, inside `extractJson` in `lib/llm.ts` |
| `GEMINI_API_KEY` | No (optional AI briefing) | Server-side only, inside `generateGeminiText` in `lib/llm.ts` |
| `STORE_BACKEND` | No (`json` by default; `supabase` for Postgres) | Server-side in `lib/store.ts` |
| `SUPABASE_URL` | Yes (for auth & Supabase store) | Server-side in `proxy.ts`, `app/actions/auth.ts`, `app/auth/callback/route.ts`, `lib/auth.ts`, `lib/auth-admin.ts`, `lib/store-supabase.ts` |
| `SUPABASE_ANON_KEY` | Yes (for auth) | Server-side in `proxy.ts`, `app/actions/auth.ts`, `app/auth/callback/route.ts`, `lib/auth.ts` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (for invites & Supabase store) | Server-side only, inside function bodies in `lib/store-supabase.ts` and `lib/auth-admin.ts` |

`SUPABASE_SERVICE_ROLE_KEY` is server-only and must never get a `NEXT_PUBLIC_` prefix. Never commit `.env.local` or anything in `data/`.

## Supabase setup

1. In your Supabase project's SQL Editor, run these three scripts once in order:
   - `supabase/schema.sql` (`series`, `meetings`, `items`)
   - `supabase/auth-schema.sql` (`series_members`)
   - `supabase/teams-schema.sql` (`teams`, `team_members`, `series_team_links`)
   All tables have Row Level Security enabled with no public policies; server-side code accesses data through the service role.
2. In Supabase Auth settings, disable public sign-up. Accounts are created only when an organizer invites an email or when an admin creates a user in the Supabase dashboard.
3. Set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to Redirect URLs.

## Demo path

A 3-minute walkthrough once series and meetings are loaded:

1. **Sign in** at `http://localhost:3000/login` using your email and password.
2. Open **Product Weekly** and click **Catch me up** (deterministic briefing from stored facts), then optionally **Write with AI** to compare with the Gemini-written version and its source line.
3. Open **Carried agenda** on Product Weekly, inspect open items sorted oldest first with age in days and flags, and click **Mark done** on one item; verify it moves to **Completed** on the series page.
4. Open **Tech Test** (or a multi-meeting series with a reversal), inspect **Review changes**, and click **Confirm** on a suggested decision reversal to see the **Superseded** badge on the earlier decision in minutes.
5. Open **Brief** on a series and set `?asOf=2026-12-06` via the **As-of date** form to view **Recent decisions**, **Open actions**, **Overdue**, and **Flags to resolve**.

## Demo seed

You can attempt to seed demo series, transcripts, extracted minutes, teams, and links with [`scripts/seed-demo.ps1`](scripts/seed-demo.ps1):

1. **One-time setup:** Create the demo accounts (`tech.member@example.com`, `mgmt.member@example.com`, and your organizer account `you@example.com`) in Supabase Auth (without sending emails), and update `$DEMO_ORGANIZER_EMAIL` at the top of `scripts/seed-demo.ps1` to match your organizer email.
2. **Copy your session cookie:** Sign in at `http://localhost:3000/login` as the organizer, open the browser Developer Tools → **Network** tab, click any request to `localhost:3000`, and copy the value of the `Cookie` header under **Request Headers**.
3. **Set the cookie and run the seed script:**

```powershell
$env:DEMO_COOKIE = "paste-cookie-header-here"
.\scripts\seed-demo.ps1
```

Each run creates new demo series (`Product Weekly (demo)` and `Tech logs (demo)`); existing series are not deleted. **Note:** `scripts/seed-demo.ps1` is not yet verified end to end (the team and member step previously returned HTTP `500` and the full seed run was skipped for time).

## Scripts

- `npm run dev`: start the Next.js development server
- `npm test`: run Vitest unit and route tests (`21` files, `121` tests)
- `npm run build`: production build and TypeScript check
- `npm audit`: check dependencies
- `.\scripts\seed-demo.ps1`: API-based demo data seeder (see [Demo seed](#demo-seed))

## Documentation

- `PRD.md`: problem, users, features, scope, and roadmap
- `DFD.md`: data flow, trust boundaries, and failure paths
- `RULES.md`: engineering, security, access-control, and extraction rules
- `DESIGN.md`: visual system, theme tokens, components, and states

## Build order

1. Part 1: Data model and JSON store (complete)
2. Part 2: Transcript ingestion (complete)
3. Part 3: Extraction with validation and source-line checks (complete)
4. Part 4 & 4b: Carry-forward agenda, status loop, and Completed history (complete)
5. Part 5: Pre-meeting brief with `?asOf` override and honest flags (complete)
6. UI and extraction polish pass (complete)
7. Level 1: Reconciliation suggestions and human confirmation (complete)
8. Level 2a: Supabase Postgres storage behind `lib/store.ts` (complete)
9. Catch me up briefing (deterministic + optional Gemini with validation fallback) (complete)
10. Level 3: Password login, invites, per-series roles, and teams (complete)

## Known issues

- Rate limiting on login, extraction, and AI briefing is in-memory per server instance (not shared globally across serverless instances).
- Reconciliation false positives are possible on paraphrased decisions because reconciliation uses heuristic rules, not a person.
- Similar wording across meetings (such as dark mode or pricing items) is not always merged across meetings.
- Extraction varies between runs; the same transcript can produce different item wording or counts.
- The Supabase free project pauses after inactivity.
- Gemini (`gemini-3.5-flash-lite`) and Groq (`openai/gpt-oss-20b`) model names and free-tier limits change and must be rechecked before a demo.
- Interactive browser CSP and client-flow checks were not run in this environment because Chrome remote debugging was unavailable.
- No audit log.
- No multi-language support.
