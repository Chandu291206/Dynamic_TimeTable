# Mobile app notes

## Bugs found in the existing web/backend code (not fixed, as requested)

| # | Where | Bug | Impact | Suggested fix |
|---|---|---|---|---|
| B1 | `backend/prisma/migrations/20261122_phase1_identity/migration.sql` | Alters `ClassRoom.academicYear` (`SET NOT NULL`), but no earlier migration creates that column. `prisma migrate deploy` on an empty database fails at this migration. | New environments can't be built from migrations; only DBs that were `db push`-ed earlier work. | Add `ADD COLUMN IF NOT EXISTS "academicYear" TEXT DEFAULT '2026-27'` before the ALTER, or squash into a baseline migration. |
| B2 | `backend/src/services/timetable-json.service.js:332` | `if (options.checkClashes !== false)` references `options`, which isn't defined (the function signature is `(rawJson, { db = prisma } = {})`). | Throws `ReferenceError: options is not defined`: every **JSON/Excel timetable upload** (`POST /api/admin/timetable/upload`) returns 500 on the website and in the app, and `npm run prisma:seed` fails. | Change the signature to `(rawJson, options = {})` and read `const { db = prisma } = options`. |
| B3 | `frontend/src/components/cr/OverrideList.jsx:30` + `pages/CRDashboard.jsx` | Delete asks twice: `window.confirm(...)` in the list, then `ConfirmDialog` in the dashboard. | Minor UX. The app uses only the ConfirmDialog. | Remove the `window.confirm` in OverrideList. |
| B4 | `frontend/src/pages/LiveMonitorPage.jsx:9-18` (`QUICK_PERIODS`) | Afternoon quick-jump times are 12-hour strings used as 24-hour times (`'01:25'`, `'02:15'`, `'03:00'`), and the labels don't match the canonical periods (e.g. "P4 (12:10)"; P4 is 11:30). | "Jump to P5/P6/P7" observes 1–3 AM, so the radar shows nothing. | Use `13:25`, `14:15`, `15:00` and labels from the period grid. The app copies the labels but uses 24-hour times (see differences below). |
| B5 | `frontend/src/pages/LiveMonitorPage.jsx:25-27,68,133` and `backend/src/utils/dates.js` (`todayAsIsoDate`) | "Today" is computed with `toISOString()` (UTC). Between 00:00 and 05:30 IST the date is still yesterday's. | Live monitor and the server's default `date` are off by one day for 5.5 hours each night. | Use an `Asia/Kolkata` date. The app always sends an explicit IST date. |
| B6 | `frontend/src/pages/LiveMonitorPage.jsx:691` | `<div style="display:contents">` inside `<tbody>`. | Invalid table markup (React warning); renders in current browsers. | Use `<Fragment>`. |

## Environment notes

- Node, JDK and the Android SDK were not installed on the dev machine. They were installed user-locally (`~/.local/opt/node`, `~/.local/opt/jdk17`, `~/Android/Sdk`).
- Local backend DB: a dedicated container `timetable_pg` (port 5433, DB `timetable_dev`). The schema was created with `prisma db push` and the existing migrations were marked applied because of B1. Seeding used an out-of-repo wrapper that defines `globalThis.options` to get past B2.

## Intentional differences from the web

(Filled in per phase.)
