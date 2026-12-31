# Project audit: GRIET Timetable

**Updated:** 31 December 2026 · **Branch:** `fix/audit` (not pushed) · **Deployed version:** `f7a83b3`
**Earlier audits:** 29 and 30 December, and earlier on 31 December

## 1. Verdict

The release blockers and most findings are fixed on `fix/audit`, and tested locally. **Release in the order in section 2.** Nothing has been checked on the live site, the live database or in a browser.

## 2. How to release

| Commit | Contents | When |
|---|---|---|
| `4c57171` | Backend and migrations. Works with the current frontend. | Step 2 |
| `2540aba` and the commit after it | Frontend, CI, deploy docs | Step 3 |
| Branch `fix/audit-cleanup` | Stops returning the token in the login response | Step 5 |

**1. Before pushing**

- Back up the database.
- Add the new columns. Running this in the Supabase SQL editor is safe with the current code:

  ```sql
  ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
  ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;
  ```

  Then run `backend/prisma/migrations/20261230000000_timetable_log/migration.sql` the same way. Check `npx prisma migrate status` before ever running `migrate deploy` on the live database.
- Look for faculty photos outside `griet.ac.in`. These stop loading from their URL, and editing those faculty is refused until the URL is changed:

  ```sql
  SELECT id, name, "imageSourceUrl" FROM "Faculty"
  WHERE "imageSourceUrl" <> '' AND "imageSourceUrl" !~* '^https?://([a-z0-9-]+\.)*griet\.ac\.in(:[0-9]+)?(/|$)';
  ```
- In Vercel, delete any `VITE_API_BASE_URL` setting. It would override the empty value in the repository.
- In Render, check that `FRONTEND_URL` is the Vercel address and that the build command runs `prisma generate`.

**2. Backend:** `git push origin 4c57171:main`. Wait for Render, then sign in on the live site and open a timetable.

**3. Frontend:** `git push origin fix/audit:main`. Everyone has to sign in again.

**4. Check on the live site:** sign-in, staying signed in after a reload, one timetable, one upload preview, one full batch upload (it now passes through Vercel, which has its own time limit), college photos, and phone screens.

**5. Later:** once step 3 has been live for a day, push `fix/audit-cleanup`.

## 3. Fixed in this branch

| IDs | What changed |
|---|---|
| P0-1 to P0-4 | Import works and is atomic; database tests need a separate database; deploys use `migrate deploy` |
| N12 | The frontend calls `/api` on its own site, so the sign-in cookie works |
| N13 | Service worker loads pages from the network first |
| N14 | New baseline migration. All migrations apply to an empty database, and it does nothing on an existing one. |
| N15, N5 | CI uses Node 22 and installs what the converter tests need |
| N9, N1 | Sections up to Z; duplicate classes refused; academic year matched however it is spelled |
| N3 | Sheets without a year, semester or academic year cannot be imported |
| N10 | Room numbers split from subjects; "30 th December" style dates are read |
| N19, N4 | Preview shows added, removed, changed and clashing sessions; "TBA" accepted |
| N7, N20 | Live views use the newest academic year of each class; search no longer loads photos and is rate limited |
| N16, N17 | Wrong current password no longer signs out; admin-set passwords must be changed; menu link added |
| N8, N18, N22, N23 | `.gitignore`, deploy docs, four-week calendar export, monitor example dates |
| C1 to C10 | Correctness fixes, including no invented room or coordinator names |
| S1 to S8 | Security fixes, including staff IDs removed from the public JSON. S2 is partly open (below). |

## 4. Still open

| ID | Severity | Finding | What is needed |
|---|---|---|---|
| P0-5 | **High** | Short JWT secret and credential-like comments in `backend/.env` | Rotate the secret and database password (yours to do) |
| N2 | High | MECH sheets, and ECE II and III year, are refused for missing staff IDs | Add the IDs to the sheets |
| N11 | High | ECE lab batches such as `VLSI Lab (A1)/ MP (A2)` import without a teacher | Decide how to store two subjects in one period |
| N21 | Medium | The proxy count for sign-in limits is unconfirmed | Check the logged client IP on Render; set `TRUST_PROXY` |
| S2 | Medium | 4 high advisories in the backend, all under `prisma` | Needs a major Prisma upgrade |
| N6 | Low | Large batch uploads are not timed | Time one after release |
| N22 | Low | Faculty calendar export ignores overrides | |
| New | Low | A few sheet cells match no course (for example `DV ALB`, `MPS LAB`, `5G`) | Fix the spelling in the sheets |

Also open: the CR integration tests are still disabled, frontend tests are shallow, `App.css`, `LiveMonitorPage.jsx` and `admin-designer.controller.js` are large, and a password change is prompted by the screen but not enforced by the server.

**Changed behaviour to expect:** uploads are refused for teachers without staff IDs (the deployed version drops them silently), new passwords need 10 characters, and new accounts are asked to change theirs.

## 5. How this was checked

| Check | Result |
|---|---|
| Backend unit tests | 127 of 127 passed |
| Integration tests, local PostgreSQL 18 | 25 passed, 6 skipped (CR tests) |
| Migrations on an empty database | All applied; two cosmetic type differences from the schema |
| Deployed schema plus the new migrations | No difference from the new schema |
| Workbooks in `docs/` | 29 of 35 sheets imported into 29 classes; 1 refused for a teacher clash, 5 for missing staff IDs |
| Frontend tests, lint, build | 4 passed; 26 warnings (the CI limit); succeeded |

- **Not checked:** live site, live database, browser rendering, the CI run on GitHub.
- The UI findings in [UI_UX_REVIEW.md](UI_UX_REVIEW.md) were not re-checked.
- Converted timetables were not compared cell by cell with the sheets.
