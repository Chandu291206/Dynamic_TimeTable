# Project audit: GRIET Timetable

**Date:** 29 December 2026 · **Commit reviewed:** `8c1d336` (main)

## 1. Verdict

The foundations are good: a clear layered backend, a sound data model, Zod validation on most writes, a proper clash engine and a draft/publish designer. The project is **not release-ready**. The main way of loading timetables is broken, and nothing in the workflow would have caught it.

| Area | Rating | Main reason |
|---|---|---|
| Core functionality | Red | Timetable import throws on every run |
| Data safety | Red | Non-atomic imports; tests and deploy scripts can hit live data |
| Security | Amber | Good basics; token storage, dependencies and TLS need work |
| Testing and delivery | Red | No CI, no frontend tests, tests share the configured database |
| Code quality | Amber | Very large files and duplicated logic |
| UX | Amber | Solid visual base; hard-coded content and date and session bugs |

## 2. P0: fix before anything else

### P0-1. Timetable import always fails
[timetable-json.service.js:332](../backend/src/services/timetable-json.service.js#L332) reads `options.checkClashes`, but `options` is never declared.

- **Reproduced** with an in-memory fake database: `ReferenceError: options is not defined`.
- **Affects** JSON upload, Excel upload (same endpoint) and `prisma db seed`.
- **Leaves partial data:** 27 create or upsert calls ran before the crash in the reproduction. The class metadata, subjects and faculty are written while the slots stay old.
- **Since** commit `dc0f171` (23 November), going by `git log -S`. The later "excel import fixed" commit only added two spreadsheet templates.

**Fix:** declare it in the signature (`{ db = prisma, checkClashes = true } = {}`) and add a test that runs the whole import.

### P0-2. Import is not atomic
The same function upserts the class, faculty and subjects, then deletes all slots ([line 344](../backend/src/services/timetable-json.service.js#L344)) and re-creates them one by one, with no transaction or clash lock. A failure midway leaves a class with a partial or empty timetable.

**Fix:** one `$transaction` with `acquireClashLock`, `createMany` for slots, and a raised timeout. Start the web scrape only after commit. For batch uploads, decide whether all classes succeed or fail together.

### P0-3. `npm test` uses whatever database `.env` names
The local `backend/.env` points at a hosted Supabase instance. The integration, designer and monitor tests use the real Prisma client and create and delete records.

**Fix:** require a separate `TEST_DATABASE_URL`, and abort the tests if it is missing or equals `DATABASE_URL`.

### P0-4. Deploy scripts run a development migration command
[deploy.sh](../deploy/deploy.sh) and `deploy.ps1` run `npm run prisma:migrate`, which is `prisma migrate dev`. That command can offer to reset the database when it detects drift. The scripts also install with `--omit=dev`, although the Prisma CLI is a dev dependency.

**Fix:** use `prisma migrate deploy` and keep the CLI available at deploy time.

### P0-5. Secrets kept in comments
`backend/.env` holds a database password and a "render jwt secret" in comment lines. The file is ignored by git, and the database password was not found in history. The JWT secret follows an obvious pattern, so it is guessable if it is really the one in production.

**Fix:** rotate both, generate the JWT secret randomly (32 bytes or more) and keep secrets only in the host's settings or a password manager.

## 3. P1: correctness

| # | Finding | Impact | Fix |
|---|---|---|---|
| C1 | CR overrides skip faculty clash checks ([cr.controller.js:115](../backend/src/controllers/cr.controller.js#L115)). Only the same class's overrides are compared, with no lock. | A CR can book a teacher who is already teaching elsewhere | Run the clash service against that date's slots and overrides, inside a locked transaction |
| C2 | "Today" is computed in UTC ([dates.js:15](../backend/src/utils/dates.js#L15), [LiveMonitorPage.jsx:27](../frontend/src/pages/LiveMonitorPage.jsx#L27)) | From 00:00 to 05:30 IST the app shows the previous day | One IST date helper, used by both sides |
| C3 | Clear timetable passes `null` to a JSON column ([admin-class.controller.js:108](../backend/src/controllers/admin-class.controller.js#L108)) | Probably fails validation in Prisma. **Not verified**, needs a database | Use `Prisma.DbNull` and test it |
| C4 | The scraper overwrites name, email and designation and clears stored photos ([faculty-web-scraper.service.js:728](../backend/src/services/faculty-web-scraper.service.js#L728)). It runs after every import. | Manual corrections are silently lost | Fill empty fields only, or flag fields as manually edited |
| C5 | Each `useAuth()` call keeps its own state ([useAuth.js](../frontend/src/hooks/useAuth.js)) | From the code, the navbar does not update after sign-in until a reload | One `AuthProvider` context, plus global handling of 401 |
| C6 | The weekly view's "w.e.f." shows the viewed week's Monday, and the academic year is fixed text ([WeeklyTimetableGrid.jsx](../frontend/src/components/WeeklyTimetableGrid.jsx)) | Official-looking header shows wrong facts | Use `effective_from` and `academic_year` from the class |
| C7 | Room 1302, two coordinator names and a calendar are hard-coded fallbacks ([timetable.service.js:360](../backend/src/services/timetable.service.js#L360)) | Other classes can show another class's details | Show "Not set" instead |
| C8 | Week view still requests the daily timetable for class `null` ([useTimetable.js](../frontend/src/hooks/useTimetable.js)) | A failing request on every week view | Return early when there is no `classId` |
| C9 | Publishing a draft does many sequential queries in one interactive transaction ([admin-designer.controller.js:576](../backend/src/controllers/admin-designer.controller.js#L576)) | Risk of hitting Prisma's default 5 s timeout on a remote database (not measured) | Batch the writes and set a timeout |
| C10 | `TimetableLog` has no migration | On a fresh database the audit log fails silently | Add the migration and use the Prisma client instead of raw SQL |

## 4. P1: security

| # | Finding | Recommendation |
|---|---|---|
| S1 | The token is returned in the login response and kept in `localStorage`, so any script injection can steal it. The cookie is `SameSite=Strict` while the frontend and API appear to be on different sites, so it is probably unused. | Proxy `/api` through Vercel so the cookie is first-party, then drop the stored token and add CSRF protection |
| S2 | 9 backend advisories (7 high) and 3 high in the frontend. `xlsx` has no fix on npm and parses uploaded files. | Run `npm audit fix`; move to the maintained SheetJS release or `exceljs` |
| S3 | The login limiter allows 15 attempts per IP per 15 minutes and counts successes ([rateLimit.js:60](../backend/src/middleware/rateLimit.js#L60)) | A campus shares few IPs: key on username and IP, and count failures only |
| S4 | TLS verification is off for image fetches ([imageProxy.js:66](../backend/src/utils/imageProxy.js#L66)), and the public image route skips the domain allowlist for stored URLs | Apply the allowlist everywhere; trust the specific certificate chain |
| S5 | No password change or reset screen; minimum length is 6; changing a password does not end existing sessions | Add self-service change, force it on first login, add a token version |
| S6 | The public timetable API returns faculty email and staff ID | Confirm this is intended; otherwise return them only to signed-in users |
| S7 | Default passwords are published in the README, and the seed falls back to `crpass` and resets passwords on each run | Fail if unset; never overwrite an existing password |
| S8 | Faculty logins are audited as `CR_LOGIN_SUCCESS` ([auth.controller.js:20](../backend/src/controllers/auth.controller.js#L20)); an HOD can create and delete other HOD accounts | Log by real role; limit HOD account management to admins |

## 5. P2: engineering health

- **No CI.** Add a GitHub Actions job: lint, unit tests, build, and integration tests against a throwaway Postgres. This would have caught P0-1.
- **No frontend tests.** Start with login, upload, override and the weekly grid.
- **Large files:** `App.css` (4,000 lines), `LiveMonitorPage.jsx` (870), `admin-designer.controller.js` (840). Split by feature.
- **Duplicate converters:** the backend and frontend Excel converters have diverged. Keep one.
- **Two deployment stories:** `deploy/` describes nginx and PM2, while the frontend is configured for Render and Vercel. Keep the one you use.
- **Clutter:** phase migration scripts, one-off fix scripts and a 2,400-line implementation plan in the root.
- **Migrations:** hand-applied phase scripts suggest the history may not match the live database. Check with `prisma migrate status` before the next release.
- **Bundle:** one 891 KB JavaScript file. Lazy-load the admin pages and `xlsx`.
- **Lint:** many effect and dependency warnings; clear them, then fail CI on new ones.

## 6. Making the site better for users

The screen-by-screen UI/UX review is in [UI_UX_REVIEW.md](UI_UX_REVIEW.md). Product ideas, in suggested order:

1. **Open straight on my class**, with a "now and next" card showing subject, room and time left.
2. **Faculty and room search:** "where is this teacher now?" and "which rooms are free?" The data already exists in the live monitor.
3. **Calendar export (.ics)** per class and per faculty.
4. **Installable app with offline cache**, so timetables open on poor campus Wi-Fi.
5. **Shareable links** that keep the date and view in the URL (both reset on reload today).
6. **Print and PDF layout** for notice boards. The stylesheet has no print rules today.
7. **Upload preview that shows changes:** added, removed and clashing sessions before saving.
8. **Change notices** when a CR posts an override.
9. **Accessibility pass:** keyboard order, tab semantics, contrast and screen-reader testing.

## 7. Suggested plan

| Stage | Contents | Size | Done when |
|---|---|---|---|
| 1. Stabilise | P0-1 to P0-5 | Small | Import works and is atomic; tests cannot reach live data |
| 2. Guard | CI, test database, migrations, `npm audit fix` | Medium | A broken import fails the build |
| 3. Correct | C1 to C10 | Medium | Each has a test or a manual check |
| 4. Harden | S1 to S8 | Medium | Tokens out of `localStorage`; no high advisories |
| 5. Grow | Refactoring and section 6 | Large | Agreed with users |

## 8. What is already good

- Clash detection written as pure functions, with an advisory lock on slot writes and publishing.
- Draft, validate and publish flow with version checks and impact warnings.
- Restrictive foreign keys and delete guards on faculty and subjects.
- Accounts are re-checked on every request, so deactivation takes effect at once.
- Security headers, a CORS allowlist, production environment checks and log redaction.
- Backup, restore and integrity scripts.
- Attention to accessibility: focus styles, ARIA labels and loading and error states.

## 9. How this was checked, and limits

| Check | Result |
|---|---|
| Backend tests with the database URL pointed at a dead port | 138 tests: 114 passed, 18 failed, 6 skipped. The failures listed are database-backed tests, which could not connect by design. |
| Frontend production build | Succeeded |
| `oxlint` | Warnings |
| `npm audit --omit=dev` | See S2 |

- **Read closely:** backend application code, schema, and the main frontend flows.
- **Sampled or searched only:** most admin screens, the stylesheet, the scraper's parsers, scripts, tests, older documents and the spreadsheets.
- **Not done:** no run against a real database, no browser testing, no check of the deployed site. The deployed version may differ from this commit.
