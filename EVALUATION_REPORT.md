# Evaluation Report — Meeting Continuity Engine

Historical snapshot. See README.md for current status.

## Summary & Criterion Verdicts

| Criterion | Score (1–5) | Verdict | One-Line Reason |
|---|---|---|---|
| 1. Code Quality | 4 / 5 | PARTIAL | `tsc --noEmit` and `next build` pass cleanly with zero `any`/suppressions, but `npm run lint` fails with 10 `react-hooks/rules-of-hooks` errors on `useSupabase` in `lib/store.ts`. |
| 2. Security | 4 / 5 | PARTIAL | Secret scoping, auth/role order (`401`/`404`/`403`), Zod validation, and `npm audit --omit=dev` (0 vulnerabilities) are solid; missing rate limiting, no `updated_at` conflict check, and 1 non-`example.com` email in `scripts/seed-demo.ps1:8`. |
| 3. Efficiency | 3 / 5 | PARTIAL | LLM timeouts fit under the 60s Vercel Hobby `maxDuration`, but SSR pages repeat `getSessionEmail()`/`listTeams()` in `app/layout.tsx` and `saveSeries` re-syncs all meetings/items with an N+1 loop in `syncItems`. |
| 4. Testing | 4 / 5 | PARTIAL | All 15 Vitest files (94 tests) pass with real assertions and zero network/data dependencies, though `lib/store-supabase.ts` assembly, `lib/llm.ts` HTTP branches, and `proxy.ts` lack direct tests. |
| 5. Accessibility | 4 / 5 | PARTIAL | Labels, landmarks, `lang="en"`, focus rings, Escape handling, and reduced motion are implemented, but `mocha` (`#967060`) on `cloud`/`surface` is below 4.5:1 (`4.17:1` / `4.39:1`) on small text labels. |
| 6. Problem Statement Alignment | 5 / 5 | PASS | Every core feature in `PRD.md` (series continuity, source-linked extraction, carried agenda, brief, honest flags, status loop, roles/teams) is built and verified. |

---

## 1. Code Quality

| Check | Evidence / Output | Status |
|---|---|---|
| `npm run build` | Succeeded (`Next.js 16.5.0 (Turbopack)`, 15/15 static pages generated) | PASS |
| `npx tsc --noEmit` | Exited `0` (`strict: true` in `tsconfig.json:7`) | PASS |
| `npm run lint` | Exited `1` — **21 problems (10 errors, 11 warnings)**: 10 `react-hooks/rules-of-hooks` errors in `lib/store.ts:19,28,37,46,54,64,72,81,90,99` (`useSupabase` naming); 1 unused var warning `DISSENT_KEYWORDS` in `lib/extract.ts:385`; 10 unused `_baseDir` warnings in `lib/store-supabase.ts` | FAIL |
| `any`, `@ts-ignore`, `eslint-disable` | `0` occurrences in tracked `.ts`/`.tsx` files | PASS |
| Files over 400 lines | `lib/store-supabase.ts` (1121 lines), `tests/extract.test.ts` (512), `lib/reconcile.ts` (483), `lib/store-json.ts` (448), `lib/extract.ts` (430) | PARTIAL |
| Pure logic free of React/Next imports in `lib/` | Only `lib/auth.ts:2` imports `next/headers` (intentional server auth adapter); all pure modules (`ids`, `text`, `ingest`, `extract`, `carry`, `reconcile`, `brief`, `briefing-facts`, `briefing`, `access`) have zero React/Next imports | PASS |
| Dead code (unused exported functions) | `0` unused exported functions in `lib/` and `components/` | PASS |
| Duplicate logic worth merging | (1) `FLAG_LABELS` / `BRIEF_FLAG_LABELS` in `components/AgendaList.tsx:10`, `components/MinutesPanel.tsx:14`, `lib/brief.ts:12`; (2) `CreateSeriesForm.tsx` and `CreateTeamForm.tsx` form state + `fetch` pattern; (3) `normalizeForMatch` (`lib/carry.ts`) vs `normalizeForReconcile` (`lib/reconcile.ts`) tokenization helpers | PARTIAL |
| Naming & folder structure consistency | Consistent App Router (`app/`), shared UI (`components/`), domain/storage/auth (`lib/`), and unit/route tests (`tests/`) | PASS |

---

## 2. Security

| Check | Evidence / Output | Status |
|---|---|---|
| Secret scan (`gsk_`, `sb_secret`, `sb_publishable`, `service_role`, `eyJ`) | Only `SUPABASE_SERVICE_ROLE_KEY` identifier names in `.env.example:6`, docs, `lib/auth-admin.ts:31`, `lib/store-supabase.ts:77`, tests, and benign npm integrity hashes in `package-lock.json:6301,6391`; `0` secret values | PASS |
| Secret scope | `SUPABASE_SERVICE_ROLE_KEY` only in `lib/store-supabase.ts:77` and `lib/auth-admin.ts:31`; `GROQ_API_KEY` and `GEMINI_API_KEY` only in `lib/llm.ts:18,113`; `0` `NEXT_PUBLIC_` secrets | PASS |
| Route auth & order (`401`, `404`, `403`) | All 19 `route.ts` files under `app/api/series` and `app/api/teams` call `getSessionEmail`, `requireAccess`, or `requireTeamAccess`; non-members receive `404` (`lib/auth.ts:80-169`, verified in `tests/auth.test.ts` and `tests/teams.test.ts`) | PASS |
| Zod body validation & ID validation | Route handlers validate IDs via `validateIdParam` (`app/api/_helpers.ts`) and parse payloads with Zod schemas | PASS |
| `dangerouslySetInnerHTML`, `error.stack`, sensitive logs | `0` `dangerouslySetInnerHTML` in `lib/`, `app/`, `components/`; `0` `error.stack` in `app/api/`; no secrets/emails logged | PASS |
| Client boundary | `0` `"use client"` files import `lib/llm`, `lib/store*`, `lib/auth-admin`, or `lib/auth` | PASS |
| `npm audit --omit=dev` | `found 0 vulnerabilities` | PASS |
| Non-`example.com` emails in tracked files | Non-`example.com` email on `scripts/seed-demo.ps1:8` | FAIL |
| Rate limiting & concurrency control | No rate limiting on login, extraction, or briefing; last-writer-wins on saves without `updated_at` check (documented in `PRD.md:98-99`) | PARTIAL |

---

## 3. Efficiency

| Check | Evidence / Output | Status |
|---|---|---|
| Largest pages & routes by code size | `app/series/[seriesId]/brief/page.tsx` (329 lines), `app/series/[seriesId]/page.tsx` (232), `app/page.tsx` (206), `app/login/page.tsx` (133), `app/actions/auth.ts` (130), `app/api/series/[seriesId]/members/route.ts` (86) | PASS |
| Repeated store reads per request | `app/layout.tsx` (`HeaderAuthControl`) calls `getSessionEmail()` + `listTeams()`, and authenticated SSR pages (`app/page.tsx`, `lib/auth.ts` `requireAccess`/`requireTeamAccess`) call `getSessionEmail()` + `listTeams()` again on the same page render | PARTIAL |
| Supabase `saveSeries` rewrite pattern | `saveSeries` (`lib/store-supabase.ts:584-666`) upserts `series` and calls `syncMeetings`, `syncItems`, `syncMembers`, and `syncTeamLinks`, re-syncing all children on every save | PARTIAL |
| N+1 query pattern in `lib/store-supabase.ts` | `syncItems` (`lib/store-supabase.ts:435-504`) loops over `meetings` and executes `SELECT` + optional `DELETE` + `UPSERT` per meeting (`listSeries` at `L668-795` avoids N+1 reads using `.in(...)`) | PARTIAL |
| LLM calls, timeouts, retry, 60s budget | Groq `REQUEST_TIMEOUT_MS = 25_000` (`lib/llm.ts:4`), `EXTRACTION_DEADLINE_MS = 55_000` & `MIN_RETRY_REMAINING_MS = 25_000` (`lib/extract-service.ts:38-39`), Gemini `GEMINI_TIMEOUT_MS = 30_000` (`lib/llm.ts:8`), both routes export `maxDuration = 60` | PASS |
| Build route table | `/api/health` (`○` Static); `/`, `/_not-found`, `/login`, `/series/*`, `/set-password`, `/teams/*` (`◐` Partial Prerender); all 19 `/api/series*` and `/api/teams*` routes + `/auth/callback` (`ƒ` Dynamic). Note: Next.js 16.5.0 Turbopack `next build` does not print per-route kB bundle sizes. | PASS |

---

## 4. Testing

| Check | Evidence / Output | Status |
|---|---|---|
| `npm test` | `15` test files passed, `94` tests passed, `0` failures | PASS |
| Coverage by module | Covered: `access`, `auth` routes & login error parity, `auth-admin`, `brief`, `briefing` + fallback, `carry`, `extract` + `dedupeWithinMeeting`, `extract-service` retry/failure, `ids`, `ingest`, `reconcile`, `store` JSON, `store-supabase` config/ID/dispatch, `teams` linking/roles, `text`. Uncovered directly: `lib/store-supabase.ts` CRUD row assembly/sync, `lib/llm.ts` HTTP/timeout/429 branches, `proxy.ts`, and remaining API routes | PARTIAL |
| Test quality | Every test file contains assertions (`7`–`56` `expect()` calls per file); `0` live network calls; `0` dependencies on `data/`; `store`/`extract-service` tests use `os.tmpdir()` | PASS |

**Recommended tests to add (ranked by value):**
1. `lib/llm.ts` unit tests with mocked `fetch` covering 200, 429, 5xx, empty content, and `AbortController` timeout paths for Groq and Gemini.
2. `lib/store-supabase.ts` unit tests with a mocked Supabase client covering `assembleSeries`, `listSeries`, and `saveSeries` (`syncMeetings`/`syncItems`) error/success paths.
3. `lib/extract-service.ts` deadline-budget test verifying retry is skipped when `< 25_000` ms remain.
4. `proxy.ts` tests verifying session cookie refresh and `/login` redirect behavior for unauthenticated requests.
5. API route tests for `POST /api/series/[seriesId]/reconcile/confirm`, `PATCH /api/series/[seriesId]/items/[itemId]`, and `PUT /api/series/[seriesId]/meetings/[meetingId]/transcript` (`413` cap).

---

## 5. Accessibility

| Check | Evidence / Output | Status |
|---|---|---|
| Every input has `<label>` or `aria-label` | All `<input>`, `<textarea>`, `<select>` elements across `app/` and `components/` have matching `<label htmlFor>` or `aria-label` (verified `CreateSeriesForm.tsx:46` `aria-label="Series name"`) | PASS |
| Circular/icon buttons have `aria-label` | `ProfileMenu.tsx:58` has `aria-label="Account menu"`, `aria-expanded`, `aria-haspopup`; `MinutesPanel.tsx:167` source buttons have descriptive `aria-label` | PASS |
| Focus rings | `Button.tsx:23`, `ProfileMenu.tsx:65`, links in `app/page.tsx`, `app/layout.tsx`, `Breadcrumbs.tsx`, and forms use `focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2` (or `ring-cocoa` on `sky` bands) | PASS |
| Landmarks & headings | `<html lang="en">` (`app/layout.tsx:38`); `<header>`, `<nav>`, `<main>` present; every page has `h1=1` and ordered headings | PASS |
| Color is never the only signal | Flags (`Needs owner`, `No due date`, `Unclear`, `Unverified`, `Carried`, `Ambiguous match`), agenda bars (`Action`/`Deferred`), and minute bars (`Decision`/`Action`/`Deferred`/`Dissent`) all include visible text labels | PASS |
| Contrast pairs | `cloud` on `denim`: **5.34:1** (PASS); `cocoa` on `sky`: **8.00:1** (PASS); `cocoa` on `cloud`: **11.42:1** (PASS); `denim` on `cloud`: **5.34:1** (PASS); **`mocha` on `cloud`: 4.17:1 (FAIL < 4.5:1 for small text)**; **`mocha` on `surface`: 4.39:1 (FAIL < 4.5:1 for small text)** | PARTIAL |
| `prefers-reduced-motion` | `motion-reduce:` classes present on `Button.tsx:25`, `ProfileMenu.tsx:65`, `app/page.tsx:89`, `app/series/[seriesId]/page.tsx:79,85` | PASS |
| Keyboard & Escape handling | `ProfileMenu.tsx:28-33` closes on Escape and calls `buttonRef.current?.focus()`, plus outside-click close; no keyboard traps | PASS |

---

## 6. Problem Statement Alignment

| Claim | Status | Evidence |
|---|---|---|
| Meetings treated as a connected series | PASS | `Series` -> `meetings[]` model (`lib/schema.ts`), `app/series/[seriesId]/page.tsx`, `lib/ingest.ts` |
| Each transcript becomes structured minutes | PASS | `PUT .../transcript` + `POST .../extract` -> `extractMeeting` (`lib/extract-service.ts`, `lib/extract.ts`, `components/MinutesPanel.tsx`) |
| Open items carry forward into the next agenda, sorted by age, with owners | PASS | `buildAgenda` (`lib/carry.ts:184+`) carries open `action`/`deferred` sorted oldest first with `ageDays` and `owner`, rendered in `components/AgendaList.tsx` |
| Pre-meeting brief with decisions, open actions, and overdue items | PASS | `buildBrief` (`lib/brief.ts`) with `?asOf=YYYY-MM-DD` rendered in `app/series/[seriesId]/brief/page.tsx` |
| Every decision and action links to the exact transcript line | PASS | `sourceLines` verified by `verifyItems` (`lib/extract.ts`) and scrolled/highlighted by `MinutesPanel.tsx` + `TranscriptEditor.tsx` |
| Honest flags for missing owners and unclear decisions, never guessed | PASS | `applyFlags` & `verifyItems` (`lib/extract.ts`) emit `needs_owner`, `no_due_date`, `unclear`, `unverified`, `carried`, `ambiguous_match` without inventing values |
| Status loop: marking an action done updates agenda and brief | PASS | `PATCH /api/series/[seriesId]/items/[itemId]` updates status in place (`AgendaList.tsx`), moves to Completed (`app/series/[seriesId]/page.tsx`), and excludes from `buildBrief` open/overdue lists |
| Target users covered: roles, teams, and per-series access | PASS | `viewer < member < secretary < organizer` (`lib/access.ts`), teams + `series.teamLinks` (`app/teams/[teamId]/page.tsx`, `SeriesTeamsPanel.tsx`), invite-only auth (`lib/auth-admin.ts`) |

**Not delivered from PRD (explicitly out of scope / roadmap in `PRD.md:87-111`):** live audio capture/transcription, calendar integration, Slack/email delivery, PDF/Word export, multi-language transcripts, audit log, rate limiting, and `updated_at` optimistic concurrency checks.

---

## Bugs & Gaps

- **M1** (Severity: `major`) — `lib/store.ts:19,28,37,46,54,64,72,81,90,99`: `npm run lint` fails with 10 `react-hooks/rules-of-hooks` errors because `useSupabase` starts with `use`. **Fix:** Rename `useSupabase` to `isSupabaseBackend`.
- **M2** (Severity: `major`) — `lib/store-supabase.ts:435-504,584-666`: `saveSeries` re-syncs all meetings/items/members/links on every write, and `syncItems` executes per-meeting queries in a loop (N+1 writes). **Fix:** Batch `items` queries across all `meetingIds` and scope saves to changed meetings/items when appropriate.
- **M3** (Severity: `major`) — `app/actions/auth.ts`, `app/api/series/[seriesId]/meetings/[meetingId]/extract/route.ts`, `app/api/series/[seriesId]/briefing/route.ts`, `lib/store-supabase.ts`: No rate limiting on login/LLM endpoints and no `updated_at` conflict check on saves. **Fix:** Add rate limiting and optimistic concurrency checks (`updated_at` guard).
- **m1** (Severity: `minor`) — `components/AgendaList.tsx`, `components/MinutesPanel.tsx`, `components/ProfileMenu.tsx`, `app/series/[seriesId]/page.tsx`: `text-mocha` on `bg-cloud` (`4.17:1`) and `bg-surface` (`4.39:1`) is under `4.5:1` for `text-xs` labels. **Fix:** Use `text-cocoa/80` or `text-cocoa` for small text labels and reserve `mocha` for borders, dividers, and large uppercase labels.
- **m2** (Severity: `minor`) — `app/layout.tsx`, `app/page.tsx`, `lib/auth.ts`: `getSessionEmail()` and `listTeams()` run twice on authenticated SSR page requests (once in `HeaderAuthControl`, once in the page/guard). **Fix:** Deduplicate per-request with React `cache()`.
- **m3** (Severity: `minor`) — `scripts/seed-demo.ps1:8`: Contains a non-`@example.com` email address. **Fix:** Replace with `you@example.com`.
- **m4** (Severity: `minor`) — `lib/extract.ts:385`, `lib/store-supabase.ts`: Unused `DISSENT_KEYWORDS` variable and unused `_baseDir` parameters trigger 11 ESLint warnings. **Fix:** Remove `DISSENT_KEYWORDS` if unused and configure/prefix unused parameters.

---

## Top 5 Improvements (Ranked by Value)

1. Rename `useSupabase` to `isSupabaseBackend` in `lib/store.ts` and remove unused lint warnings so `npm run lint` passes (`0` errors) — **before submission**.
2. Replace the email in `scripts/seed-demo.ps1:8` with `you@example.com` — **before submission**.
3. Switch `text-xs` `text-mocha` labels on `surface`/`cloud` to `text-cocoa/80` or `text-cocoa` so every normal-text contrast pair exceeds `4.5:1` — **before submission**.
4. Add unit tests for `lib/llm.ts` HTTP/timeout/429 paths and `lib/store-supabase.ts` row assembly/sync — **after**.
5. Batch `syncItems` queries in `lib/store-supabase.ts`, add `updated_at` optimistic concurrency checks, and add rate limiting on auth/LLM routes — **after**.

---

## Not Verified

- Live authenticated end-to-end flow on the deployed Vercel URL (`https://meeting-continuity-system.vercel.app`), live Groq/Gemini API responses, and end-to-end `scripts/seed-demo.ps1` execution (excluded by read-only audit rules).
- Client-side bundle kB sizes per route (`next build` with Next.js 16.5.0 Turbopack outputs route rendering modes `○`/`◐`/`ƒ` without per-route kB sizes).
