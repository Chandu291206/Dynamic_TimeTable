# Implementation plan: GRIET Timetable

**Date:** 29 December 2026 · **Baseline:** `8c1d336`
**Sources:** [PROJECT_AUDIT.md](PROJECT_AUDIT.md) (IDs P0, C, S) and [UI_UX_REVIEW.md](UI_UX_REVIEW.md) (IDs U)

## How to use this plan

- One branch and pull request per **work item** (for example `1.1`). Do not commit to `main` directly.
- A phase is finished only when its **exit criteria** pass.
- Sizes: **S** = a few hours, **M** = one to a few days, **L** = a week or more. Adjust to your team.
- Items marked **[Decision]** use the stated default until you say otherwise (see the last section).

| Phase | Goal | Size | Depends on |
|---|---|---|---|
| 1 | Make import work, safely | M | 0 |
| 2 | Test database, CI, migrations, deploy | M | 0 |
| 3 | Correctness fixes | M | 1, 2 |
| 4 | Security hardening | M | 2 |
| 5 | UI quick wins and phone layouts | M | 2 |
| 6 | Faster daily use | M | 3, 5 |
| 7 | Design system and refactoring | L | 5 |
| 8 | New features | L | 6 |

Phases 1 and 2 can run side by side. Phases 4 and 5 can run side by side.


## Phase 1: make import work, safely

### 1.1 Fix the crash (P0-1) · S
File: `backend/src/services/timetable-json.service.js`

- Change the signature to `importTimetableJson(rawJson, { db = prisma, checkClashes = true } = {})`.
- Replace `options.checkClashes !== false` with `checkClashes`.
- New `backend/test/timetable-import.test.js`, using an in-memory fake `db` and a stubbed scraper:
  - sample CSE file imports 24 slots;
  - a teacher already booked elsewhere raises `ClashError`;
  - `checkClashes: false` skips that check.

### 1.2 Limit clash checks to the same academic year · S
The check loads slots from all other classes, whatever their year. The same applies to single-slot and designer checks.

- Filter by `class: { academicYear }` in the import, in `validateSlotNoClash`, in `getFacultyBusyMap`, in the conflicts report and in the four designer queries.
- Put the filter in one helper in `clash.service.js`.
- Test: the same teacher and time in 2025-26 and 2026-27 is not a clash.

**[Decision D1]** Default: a teacher in two classes at once is always a clash. If combined sessions are real (electives, training), allow them when subject, time and room all match.

### 1.3 Make import atomic (P0-2) · M
- Split the service into `importWithin(tx, json, opts)` (database work only) and a wrapper that opens `prisma.$transaction(..., { maxWait: 10000, timeout: 60000 })`.
- First statement inside: `acquireClashLock(tx)`.
- Pass `tx` to every query, including class, faculty and subject upserts.
- Before deleting, reject two entries with the same day and start time with a 400 naming them.
- Replace the create loop with `tx.timetableSlot.createMany`.
- Move the web scrape out of the service (removed entirely in 3.4).
- In `admin-class.controller.js` `uploadTimetable`: run a whole batch in **one** transaction **[Decision D2]**, and write logs only after commit.
- Return clashes as 409 and unexpected errors as a generic 500, without the raw message.

**Verify** (on the test database from 2.1): force a failure on the third class of a batch and confirm that no class, slot, subject or faculty row changed.

**Exit:** JSON and Excel uploads succeed on a staging copy; a failed upload changes nothing. Deploy this phase as soon as it passes.

---

## Phase 2: test database, CI, migrations, deploy

### 2.1 Separate test database (P0-3) · S
- New `backend/test/helpers/test-db.js`: throw if `TEST_DATABASE_URL` is missing or equals `DATABASE_URL`, then assign it to `process.env.DATABASE_URL`.
- Require it on the **first line** of `api-integration`, `designer` and `admin-monitor` tests, before `app` or `prisma`.
- Move those three into `test/integration/`. Set `test:unit` to the remaining files and `test:integration` to the folder (today `test:unit` runs everything).
- Update the relative imports, and apply the same guard to the `smoke-*` scripts that write data.

### 2.2 Missing migration (C10) · S
- Add `prisma/migrations/<timestamp>_timetable_log/migration.sql` using the `CREATE TABLE IF NOT EXISTS` and index statements from `scripts/init-logs-table.js`, so it is safe on the live database.
- Replace the raw SQL in `timetable-log.service.js` with `prisma.timetableLog.create` and `findMany`.

### 2.3 Reconcile migration history · M
- On an empty database: `prisma migrate deploy`, then `prisma migrate diff` against `schema.prisma`. Add a migration for any difference.
- On a **restored copy** of production: for each change already applied by hand, use `prisma migrate resolve --applied <name>`, then `migrate deploy`.
- Repeat on production only after the copy succeeds. Then delete the `apply-phase*.js` scripts.

### 2.4 Continuous integration · M
New `.github/workflows/ci.yml`, on pull requests and pushes to `main`:

| Job | Steps |
|---|---|
| backend | Node 20, Postgres service, `npm ci`, `prisma generate`, `migrate deploy`, `db seed`, unit tests, integration tests |
| frontend | `npm ci`, `npm run lint`, `npm run build` |

Use throwaway values for all secrets. Then require both jobs to pass before merging.

Expect some integration tests to fail on the first run, since they have not been run in this review. Fix them before making the check required.

### 2.5 Safe deployment (P0-4) · S
- Add `"prisma:deploy": "prisma migrate deploy"` and use it in `deploy.sh`, `deploy.ps1`, `deploy/README.md` and the host's build command.
- Move `prisma` to `dependencies`.
- **[Decision D3]** Default: Render and Vercel are the real targets; archive the nginx, PM2 and systemd files.

### 2.6 Dependencies · S
- `npm audit fix` in both folders, then run CI. `xlsx` is handled in 4.2.

**Exit:** CI is green and required; removing the Phase 1 fix makes it fail; tests refuse to run against the live database.

---

## Phase 3: correctness

| Item | Changes | Done when | Size |
|---|---|---|---|
| **3.1** Override clashes (C1) | In `cr.controller.js` `createOverride`, open a transaction and take the clash lock. Build the **effective** schedule for that date (same-year slots with that date's overrides applied) and reject a teacher who is busy. Check both batch teachers. Show the clash in `OverrideForm.jsx`. | Tests: busy teacher gives 409; teacher freed by another override is allowed; two simultaneous requests yield one success | M |
| **3.2** IST dates (C2) | `utils/dates.js` `todayAsIsoDate` uses `Asia/Kolkata`. Add `todayIst()` in the frontend and use it in `TimetablePage`, `OverrideForm`, `LiveMonitorPage` and `FacultyDashboard`. | Test with the clock at 19:00 UTC returns the next day | S |
| **3.3** Clear timetable (C3) | Reproduce on the test database, then use `Prisma.DbNull`. | Integration test clears slots, overrides and metadata | S |
| **3.4** Scraper (C4) | Remove the automatic scrape after import. Fill only empty fields (treat designation "Faculty" as empty). Never clear `imageData` unless a new image URL is saved. **[Decision D4]** | Test: an edited name and stored photo survive a scrape | M |
| **3.5** Shared sign-in state (C5) | New `AuthProvider`; `useAuth` reads from context. On a 401, `client.js` clears the session and redirects. | Navbar updates on sign-in without reload; expired token returns to login | M |
| **3.6** Real class details (C6, C7) | Weekly header uses `effective_from` and `academic_year` (parse `DD-MM-YYYY`). Remove default room, coordinator names, almanac and "Monday as effective date"; show "Not set" or hide. | Two classes with different data show their own values | S |
| **3.7** Stray request (C8) | Return early in `useTimetable` without a `classId`. | No `/timetable/null` in the network tab | S |
| **3.8** Draft writes (C9) | `createMany` in `createDraft`; batch deletes and creates in `publishDraft`; set a 30 s timeout. | A full 42-slot week publishes on staging | S |

**Exit:** each row has a passing test or a written manual check.

---

## Phase 4: security hardening

### 4.1 Cookie-only sessions (S1) · M
1. In `frontend/vercel.json`, add a `/api/:path*` rewrite to the Render API **above** the catch-all.
2. Use an empty API base URL in production.
3. Set the cookie to `SameSite=Lax`; reject state-changing requests whose `Origin` is not allowed.
4. Check the client IP behind the extra proxy and adjust `trust proxy`, or rate limiting will see Vercel's address.
5. Remove the token from the login response body and from `localStorage`. Tests then read the cookie.

Release the frontend and backend together. Users will need to sign in again.

### 4.2 Spreadsheet library (S2) · M
- Delete the unused backend converter and backend `xlsx` dependency.
- Install the maintained SheetJS release in the frontend from its official distribution.
- Add converter tests using the two templates in `docs/` first, so behaviour can be compared.

### 4.3 Remaining items
| Item | Changes | Size |
|---|---|---|
| S3 | Key the limiter on username plus IP; count failures only; add a looser per-IP cap | S |
| S4 | Apply the domain allowlist to stored image URLs; replace `rejectUnauthorized: false` with the missing certificate chain | S |
| S5 | Migration adding `mustChangePassword` and `tokenVersion`; change-password endpoint and screen; bump the version on change or reset; minimum 10 characters for new passwords | M |
| S6 | Remove email and staff ID from public responses **[Decision D5]** | S |
| S7 | Seed fails without passwords set and never overwrites one; remove defaults from the README | S |
| S8 | Audit event follows the real role; only `ADMIN` manages `HOD` accounts | S |

**Exit:** no token in browser storage; `npm audit --omit=dev` shows no high findings; tests cover each S item that changes behaviour.

---

## Phase 5: UI quick wins and phone layouts

| Item | Changes | Done when | Size |
|---|---|---|---|
| **5.1** Room on day view (U3) | Add room to `TimetableCell.jsx` | Every non-lunch card shows a room or "TBA" | S |
| **5.2** Sign-in entry (U6) | One "Staff sign in" link and page, routed by role; keep old URLs as redirects | All roles land on their dashboard | S |
| **5.3** Period buttons (U7) | Build `QUICK_PERIODS` from database periods | Each button lands inside its own period | S |
| **5.4** Room formatting (U8) | One `formatRoom` helper | No "Room Room" | S |
| **5.5** Buttons and wording | One secondary "Sign out" in the navbar; "Refresh profile"; API status only on failure; readable class names | Reviewed on each dashboard | S |
| **5.6** Phone day view (U1) | Under 600 px hide the initials block, full-width card, time on one line, badge wraps | No clipping at 320, 390 and 430 px | M |
| **5.7** Phone week view (U2) | Day tabs and vertical list under 600 px, today selected; directory tables become cards | All periods reachable without sideways scroll | M |

**Exit:** screenshots at 390 and 1366 px reviewed, plus a check on one real Android phone and one iPhone.

---

## Phase 6: faster daily use

| Item | Changes | Size |
|---|---|---|
| **6.1** Compact header and "Now / Next" card with room and time left (U4) | M |
| **6.2** Year, branch and section picker on Home; remember the choice (U5) | M |
| **6.3** Keep date and view in the URL, such as `?view=week&date=2026-12-29` | S |
| **6.4** Merge double and triple periods in weekly and faculty grids (U9) | M |
| **6.5** Remove initials from grid cells; show full name and room (U10) | S |
| **6.6** CR flow: tap today's session, choose substitute, room change or cancel, preview, save (U11) | M |
| **6.7** Page titles, styled search, admin tab scrolling on phones | S |

**Exit:** a student reaches "what is next" in one tap from a returning visit; watch three students and one CR use it and record problems.

---

## Phase 7: design system and refactoring

1. **Tokens:** about 10 colours, 6 type sizes, 4 px spacing; minimum 12 px text and 44 px touch targets.
2. **Shared components:** `Button`, `Card`, `Tabs`, `Input`, `Badge`, `PageHeader`; one SVG icon set.
3. **Split large files** as each screen is touched: `App.css`, `LiveMonitorPage.jsx`, `admin-designer.controller.js`.
4. **Code splitting:** lazy-load admin pages and `xlsx`. Target: main bundle under 300 KB before compression.
5. **Frontend tests** (Vitest and Testing Library): sign-in, upload, override, weekly grid.
6. **Cleanup:** clear lint warnings and fail CI on new ones; remove one-off scripts; move old plans to `docs/archive/`.

Move one screen per pull request and compare screenshots before and after.

**Exit:** no lint warnings, frontend tests in CI, bundle target met.

---

## Phase 8: new features

Build in this order unless user feedback says otherwise. Plan each one separately before starting.

| Order | Feature | Notes | Size |
|---|---|---|---|
| 1 | Faculty and free-room search | Reuses live monitor logic; check what may be public (D5) | M |
| 2 | Calendar export (.ics) | Per class and faculty; decide how overrides update | M |
| 3 | Installable app with offline cache | Show "last updated" so stale data is obvious | M |
| 4 | Upload preview of changes | Dry run of the Phase 1 import: added, removed, clashing | M |
| 5 | Print and PDF layout | Week view on one landscape A4 page | S |
| 6 | Change notices for overrides | Needs a delivery channel | L |
| 7 | Accessibility pass | Keyboard, screen reader, contrast | M |

---

## Rollout for every release

1. CI green.
2. Back up the database if there is a migration.
3. Try it on a staging copy.
4. Deploy backend, then frontend.
5. Check health, sign-in, one public timetable and one upload.
6. If it fails, redeploy the previous commit. Restore the database only if a migration damaged data.

## Decisions to confirm

| ID | Question | Default used above |
|---|---|---|
| D1 | Can one teacher legitimately take two classes at the same time? | No |
| D2 | If one class in a batch upload fails, should the others still save? | No, all or nothing |
| D3 | Is production Render + Vercel + Supabase? | Yes |
| D4 | May the scraper replace names and designations typed by an admin? | No, fill empty fields only |
| D5 | Should faculty email and staff ID be public? | No |
