# Meeting Continuity Engine

Meetings don't connect. This app treats recurring meetings as one connected series. It turns each transcript into structured minutes, carries open items into the next agenda, and generates a one-page brief before the next meeting. Every decision and action links back to the exact transcript line it came from.

## Status

MVP in progress. Target: hackathon demo.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- Zod for validation
- JSON file store (later: Supabase Postgres)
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

## Scripts

- `npm run dev`: start the app
- `npm test`: run unit tests (carry-forward and link checks)
- `npm run build`: production build
- `npm audit`: check dependencies before a demo

## Documentation

- `PRD.md`: problem, users, features, scope
- `DFD.md`: data flow and system boundaries
- `RULES.md`: engineering and AI-agent rules
- `DESIGN.md`: visual system and component behavior

## Build order

1. Data model and JSON store
2. Transcript ingestion
3. Extraction with validation and source-line checks
4. Minutes view
5. Carry-forward agenda
6. Pre-meeting brief
7. Status loop (mark done updates agenda and brief)
8. Honest flags

Build and verify one part before starting the next.

## Environment

| Variable | Required | Where it's used |
|---|---|---|
| `GROQ_API_KEY` | Yes | Server-side only, in Route Handlers |
## Known issues (extraction)

- Dissent items are sometimes flagged `unverified` because the cited line doesn't contain the exact wording of the item. Tune the overlap check or the dissent prompt in a later part.
- Short items (under 4 words) get the `unclear` flag even when the meaning is clear. Refine the word-count rule.
- Extraction is single-meeting only. Decisions are not yet reconciled with later reversals; that happens in the carry-forward part.
- The model's output varies between runs. Re-running extraction on the same transcript can change item wording and counts.

Never commit `.env.local`. Never expose keys to client components.