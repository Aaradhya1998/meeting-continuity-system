# Meeting Continuity Engine

Meetings don't connect. This app treats recurring meetings as one connected series. It turns each transcript into structured minutes, carries open items into the next agenda, and generates a one-page brief before the next meeting. Every decision and action links back to the exact transcript line it came from.

## Status

MVP complete for hackathon demo (local JSON store).

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS
- Zod for validation
- JSON file store (`data/store.json`, later: Supabase Postgres)
- Groq API (free tier) behind `lib/llm.ts`
- Vitest for tests

## Quick start

1. Install Node.js LTS. Check with `node -v`.
2. Create a Groq account at console.groq.com and generate an API key.
3. Copy `.env.example` to `.env.local` and set `GROQ_API_KEY`.
4. Install and run:

```bash
npm install
npm run dev
```

5. Open http://localhost:3000.

## Demo path

A 3-minute walkthrough using the sample transcripts in `samples/`:

1. On the home page, create a series (for example, `Product Weekly`) and open it.
2. Add three meetings with these dates and paste the matching transcript into each:
   - `2026-11-03`: paste `samples/meeting-1.txt`, click **Save transcript**, then click **Extract minutes**.
   - `2026-11-10`: paste `samples/meeting-2.txt`, click **Save transcript**, then click **Extract minutes**.
   - `2026-11-17`: paste `samples/meeting-3.txt`, click **Save transcript**, then click **Extract minutes**.
3. Return to the series page and open **Carried agenda**. Review the open actions and deferred items sorted oldest first, and click **Mark done** on one item.
4. Return to the series page and open **Brief**, then set the **As-of date** to `2026-12-06` and click **Update** (or open `/series/<seriesId>/brief?asOf=2026-12-06`) to view recent decisions, open actions, overdue items, and flags to resolve.

## Demo seed

You can seed all demo series, transcripts, extracted minutes, teams, and links automatically with `scripts/seed-demo.ps1`:

1. **One-time setup:** Create the demo accounts (`tech.member@example.com`, `mgmt.member@example.com`, and your organizer account) in Supabase Auth (without sending emails), and update `$DEMO_ORGANIZER_EMAIL` at the top of `scripts/seed-demo.ps1` to match your organizer email.
2. **Copy your session cookie:** Sign in at `http://localhost:3000/login` as the organizer, open the browser Developer Tools → **Network** tab, click any request to `localhost:3000`, and copy the value of the `Cookie` header under **Request Headers**.
3. **Set the cookie and run the seed script:**

```powershell
$env:DEMO_COOKIE = "paste-cookie-header-here"
.\scripts\seed-demo.ps1
```

Each run creates new demo series (`Product Weekly (demo)` and `Tech logs (demo)`); existing series are not deleted.

## Scripts

- `npm run dev`: start the app
- `npm test`: run unit tests (Vitest)
- `npm run build`: production build
- `npm audit`: check dependencies before a demo

## Documentation

- `PRD.md`: problem, users, features, scope
- `DFD.md`: data flow and system boundaries
- `RULES.md`: engineering and AI-agent rules
- `DESIGN.md`: visual system and component behavior

## Build order

1. Data model and JSON store (done)
2. Transcript ingestion (done)
3. Extraction with validation and source-line checks (done)
4. Minutes view (done)
5. Carry-forward agenda (done)
6. Pre-meeting brief (done)
7. Status loop (mark done updates agenda and brief) (done)
8. Honest flags (done)

## Environment

| Variable | Required | Where it's used |
|---|---|---|
| `GROQ_API_KEY` | Yes | Server-side only, in `lib/llm.ts` (called by Route Handlers) |

Never commit `.env.local`. Never expose keys to client components.

## Known issues

- Matching is conservative. Two similar actions from different meetings both appear on the agenda until one is marked done by hand. Ambiguous matches are flagged "Ambiguous match" and never merged.
- Extraction varies between runs. The same transcript can produce different wording, counts, or dates. Results are checked against the transcript line by line, but a fresh run is not guaranteed to match an earlier one.
- Decisions are not reconciled across reversals. If a later meeting reverses an earlier decision, both decisions remain in the minutes. Reversal tracking is planned for the carry-forward step.
- Dissent sometimes gets the "Unverified" flag when the cited line paraphrases the disagreement.
- Storage is a local JSON file. Data does not persist on serverless hosts such as Vercel. Supabase persistence is planned.
- No login or roles yet. Anyone who can reach the server can read and change data.
- Transcript text is sent to Groq's API for extraction. Use fictional or non-sensitive transcripts.
