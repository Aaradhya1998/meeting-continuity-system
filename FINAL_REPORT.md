# Pre-Deployment Verification Report — Meeting Continuity Engine

Historical snapshot. See README.md for current status.

## Summary

The Meeting Continuity Engine passed 27 of 28 verification checks, with 1 minor failure and 0 checks not run. All 15 Vitest test files (94 tests) pass, the Next.js 16.5.0 production build succeeds with zero TypeScript errors, `npm audit --omit=dev` reports 0 vulnerabilities, all 19 `/api/series` and `/api/teams` route handlers enforce authentication/authorization and build as dynamic routes, timeout budgets fit within the 60-second Vercel Hobby `maxDuration`, and all 6 unauthenticated live GET smoke tests against `http://localhost:3000` returned the expected status codes and redirects. The single failure is a non-`@example.com` email address left in the local helper script `scripts/seed-demo.ps1` (line 8), which is not part of the deployed Next.js runtime.

**Overall verdict: READY WITH NOTES**

## Results Table

| # | Check | Command or Location | Result | Status |
|---|---|---|---|---|
| 1 | Recent commits & timeout commit | `git log --oneline -3` | `20ea5b3 Deploy: function timeouts for Vercel`, `2a59adf Docs: update README, PRD, DFD, DESIGN, RULES to current state`, `b580677 Demo ready: verified end to end`; timeout changes committed | PASS |
| 2 | Working tree clean / no secret or data files | `git status` | `On branch main`, `nothing to commit, working tree clean` | PASS |
| 3 | `.env.local` and `data` untracked | `git ls-files .env.local data` | Empty output (neither tracked) | PASS |
| 4 | `.env.local` ignored by Git | `git check-ignore -v .env.local` | `.gitignore:33:.env*.local` matches `.env.local` | PASS |
| 5 | Unit and route test suite | `npm test` | 15 test files passed, 94 tests passed, 0 failures | PASS |
| 6 | Production build & TypeScript check | `npm run build` | Compiled with Next.js 16.5.0 (Turbopack), TypeScript passed, 15/15 pages generated | PASS |
| 7 | Production dependency audit | `npm audit --omit=dev` | `found 0 vulnerabilities` | PASS |
| 8 | Mojibake scan (`â€`, `âœ`, `â†`, `Ã`) | Tracked files in `lib/`, `app/`, `components/`, `tests/`, `scripts/`, `docs/`, `*.md` | 0 matches | PASS |
| 9 | Secret-looking strings scan (`gsk_`, `sb_secret`, `sb_publishable`, `service_role`, `eyJ`) | Tracked files (excluding `.env.local`, `data`, `node_modules`, `.next`) | Only `SUPABASE_SERVICE_ROLE_KEY` identifier references in `.env.example`, docs, `lib/auth-admin.ts:31`, `lib/store-supabase.ts:77`, tests, and benign npm integrity substrings in `package-lock.json:6301,6391`; 0 real secret values | PASS |
| 10 | `SUPABASE_SERVICE_ROLE_KEY` scope | Tracked runtime code | Only `lib/store-supabase.ts:77` and `lib/auth-admin.ts:31` | PASS |
| 11 | `GROQ_API_KEY` and `GEMINI_API_KEY` scope | Tracked runtime code | Only `lib/llm.ts:18` (`GROQ_API_KEY`) and `lib/llm.ts:113` (`GEMINI_API_KEY`) | PASS |
| 12 | `NEXT_PUBLIC_` prefix check | Tracked runtime code | 0 matches in code (`RULES.md:26` prose rule only) | PASS |
| 13 | `dangerouslySetInnerHTML` check | `lib/`, `app/`, `components/` | 0 matches | PASS |
| 14 | `error.stack` leak check | `app/api/` | 0 matches | PASS |
| 15 | Auth guard on every `/api/series` and `/api/teams` route | All 19 `route.ts` files under `app/api/series` and `app/api/teams` | All 19 call `getSessionEmail`, `requireAccess`, or `requireTeamAccess` | PASS |
| 16 | Client components do not import server modules | All 12 `"use client"` files under `app/` and `components/` | 0 imports of `lib/llm`, `lib/store*`, `lib/auth-admin`, or `lib/auth` | PASS |
| 17 | Non-`example.com` emails in docs and code | Tracked `.ts`, `.tsx`, `.md`, `.ps1`, `.sql` files | Match at `scripts/seed-demo.ps1:8` (classified as `BUG`, minor) | FAIL |
| 18 | Vercel `maxDuration = 60` exports | `app/api/series/[seriesId]/meetings/[meetingId]/extract/route.ts:8`, `app/api/series/[seriesId]/briefing/route.ts:13` | Both export `export const maxDuration = 60;` with Vercel Hobby limit comment | PASS |
| 19 | Extraction timeout & retry budget | `lib/llm.ts:4`, `lib/extract-service.ts:38-39` | `REQUEST_TIMEOUT_MS = 25_000`, `EXTRACTION_DEADLINE_MS = 55_000`, `MIN_RETRY_REMAINING_MS = 25_000`; worst-case 2 attempts + parsing <= 55s (< 60s) | PASS |
| 20 | `.env.example` variable names & empty values | `.env.example:1-6` | Lists `GROQ_API_KEY=`, `GEMINI_API_KEY=`, `STORE_BACKEND=`, `SUPABASE_URL=`, `SUPABASE_ANON_KEY=`, `SUPABASE_SERVICE_ROLE_KEY=` with no values after `=` | PASS |
| 21 | Supabase SQL schemas present and key-free | `supabase/schema.sql`, `supabase/auth-schema.sql`, `supabase/teams-schema.sql` | All 3 files exist; 0 key pattern hits | PASS |
| 22 | Next.js build route classification | `npm run build` route table | `/api/health` is `○ (Static)`; all 19 `/api/series*` and `/api/teams*` routes plus `/auth/callback` are `ƒ (Dynamic)`; `Proxy (Middleware)` is `ƒ` | PASS |
| 23 | Live `GET /api/health` | `http://localhost:3000/api/health` | `HTTP/1.1 200 OK`, `{"ok":true,"schemaVersion":1}` | PASS |
| 24 | Live `GET /api/series` | `http://localhost:3000/api/series` | `HTTP/1.1 401 Unauthorized` | PASS |
| 25 | Live `GET /api/series/00000000-0000-0000-0000-000000000000/agenda` | `http://localhost:3000/api/series/00000000-0000-0000-0000-000000000000/agenda` | `HTTP/1.1 401 Unauthorized` | PASS |
| 26 | Live `GET /` | `http://localhost:3000/` | `HTTP/1.1 307 Temporary Redirect`, `location: /login` | PASS |
| 27 | Live `GET /login` | `http://localhost:3000/login` | `HTTP/1.1 200 OK`, response contains `Sign in` | PASS |
| 28 | Live `GET /set-password` | `http://localhost:3000/set-password` | `HTTP/1.1 307 Temporary Redirect`, `location: /login` | PASS |

### Test Coverage Summary

15 Vitest files (94 tests) cover:

- `tests/access.test.ts` (9 tests): `can` role permission matrix, `rolesRank`, case-insensitive `roleFor`, and `effectiveRole` across direct and linked-team memberships.
- `tests/auth.test.ts` (7 tests): Route auth enforcement (`401` signed-out, `404` non-member, `403` viewer/non-organizer, `200` secretary/organizer, `400` email validation, `409` last organizer protection) and identical error redirects for wrong password vs. unknown email.
- `tests/auth-admin.test.ts` (3 tests): `inviteOrFindUser` new invite, existing user lookup, and generic error handling.
- `tests/brief.test.ts` (4 tests): `buildBrief` empty series, recent decisions from last two meetings, open/overdue/flagged items, and `?asOf` date cutoff.
- `tests/briefing.test.ts` (6 tests): `buildBriefingFacts`, `renderDeterministicBriefing`, `validateBriefingOutput`, and `GET /api/series/[seriesId]/briefing` fallback on Gemini failure.
- `tests/carry.test.ts` (8 tests): `normalizeForMatch`, `similarity`, `matchItem` (match, owner mismatch, ambiguous), `buildAgenda`, `markDone`, and `buildCompleted`.
- `tests/extract.test.ts` (22 tests): `buildPrompt`, `parseModelOutput`, `verifyItems` (line bounds, 60% overlap, date grounding), `applyFlags`, and `dedupeWithinMeeting`.
- `tests/extract-service.test.ts` (4 tests): `extractMeeting` success, single retry on invalid JSON, `extraction_failed` after two invalid responses, and `NO_TRANSCRIPT` guard.
- `tests/ids.test.ts` (4 tests): `isValidId` and `assertValidId` valid/invalid ID checks.
- `tests/ingest.test.ts` (6 tests): `createSeries`, `addMeeting`, and `attachTranscript` validation and line numbering.
- `tests/reconcile.test.ts` (7 tests): `findReversals` (including sprint-length and weekday/time-of-day reversals), `findSuggestedClosures`, `applyReconciliation`, and schema backward compatibility.
- `tests/store.test.ts` (4 tests): Empty store fallback, atomic `writeStore`/`readStore` round-trip, `saveSeries`/`getSeries`, and ID validation.
- `tests/store-supabase.test.ts` (3 tests): `CONFIG_MISSING` guard, ID validation before client creation, and `STORE_BACKEND` dispatch.
- `tests/teams.test.ts` (3 tests): `POST /api/series/[seriesId]/teams` role/404 checks, effective team role inheritance, and `409` when removing the last team organizer.
- `tests/text.test.ts` (4 tests): `normalizeTranscript` control-character stripping, 1-based numbering, CRLF normalization, and 200,000-character cap.

Modules without direct unit/integration tests: `lib/store-supabase.ts` CRUD row assembly, `lib/llm.ts` HTTP and timeout branches, `proxy.ts`, and the route handlers outside those tested in `tests/auth.test.ts`, `tests/briefing.test.ts`, and `tests/teams.test.ts`.

## Bugs Found

- **B1** (Severity: `minor`, Classification: `BUG`)
  - **File and line:** `scripts/seed-demo.ps1:8`
  - **Evidence:** `$DEMO_ORGANIZER_EMAIL` is set to a real-looking email address not at `@example.com` (address omitted).
  - **Suggested fix:** Replace the value on line 8 with `you@example.com` to match `README.md` instructions.

## Config Items to Do Before Deploying

- [ ] Set `GROQ_API_KEY` in Vercel project environment variables.
- [ ] Set `GEMINI_API_KEY` in Vercel project environment variables (optional; required for AI briefing mode).
- [ ] Set `STORE_BACKEND=supabase` in Vercel project environment variables.
- [ ] Set `SUPABASE_URL` in Vercel project environment variables.
- [ ] Set `SUPABASE_ANON_KEY` in Vercel project environment variables.
- [ ] Set `SUPABASE_SERVICE_ROLE_KEY` in Vercel project environment variables (server-only, never `NEXT_PUBLIC_`).
- [ ] Update Supabase Auth **Site URL** and add `https://<your-vercel-domain>/auth/callback` to **Redirect URLs**.

## Known Issues Accepted for This Release

- No rate limiting on login, extraction, or briefing.
- Last-writer-wins on saves, with no `updated_at` conflict check.
- Same-meeting duplicate actions can appear when extracted before the dedupe fix (demo Tech-1 minutes were saved before the fix; accepted by owner).
- Extraction varies between runs; reconciliation heuristics can produce false positives.
- Demo seed script not run end to end (team member step returned 500).
- Supabase free project pauses when idle.
- Groq and Gemini model names and free-tier limits must be rechecked before the demo.
- Vercel deployment not yet verified.

## Not Verified

All 28 checks in sections 1–5 ran and completed (0 `NOT RUN`). The items listed in **Known Issues Accepted for This Release** (live Vercel deployment, end-to-end `scripts/seed-demo.ps1` execution, and live Groq/Gemini/Supabase quota behavior) were outside the scope of this read-only verification pass.

## Next Steps After Deployment

1. Replace the placeholder email in `scripts/seed-demo.ps1:8` with `you@example.com` in a follow-up commit.
2. Verify `/api/health`, `/login`, `/auth/callback?next=/set-password`, series extraction, and AI briefing on the live Vercel URL.
3. Confirm Supabase project is active (unpaused) and recheck Groq (`openai/gpt-oss-20b`) and Gemini (`gemini-3.5-flash-lite`) model availability before the demo.
