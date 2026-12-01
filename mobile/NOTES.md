# Mobile app notes

## Bugs found in the existing web/backend code (not fixed, as requested)

| # | Where | Bug | Impact | Suggested fix |
|---|---|---|---|---|
| B1 | `backend/prisma/migrations/20261122_phase1_identity/migration.sql` | Alters `ClassRoom.academicYear` (`SET NOT NULL`), but no earlier migration creates that column. `prisma migrate deploy` on an empty database fails at this migration. | New environments can't be built from migrations; only DBs that were `db push`-ed earlier work. | Add `ADD COLUMN IF NOT EXISTS "academicYear" TEXT DEFAULT '2026-27'` before the ALTER, or squash into a baseline migration. |
| B2 | `backend/src/services/timetable-json.service.js:332` | `if (options.checkClashes !== false)` references `options`, which isn't defined (the function signature is `(rawJson, { db = prisma } = {})`). | Throws `ReferenceError: options is not defined`: every **JSON/Excel timetable upload** (`POST /api/admin/timetable/upload`) returns 500 on the website and in the app, and `npm run prisma:seed` fails. | Change the signature to `(rawJson, options = {})` and read `const { db = prisma } = options`. |
| B3 | `frontend/src/components/cr/OverrideList.jsx:30` + `pages/CRDashboard.jsx` | Delete asks twice: `window.confirm(...)` in the list, then `ConfirmDialog` in the dashboard. | Minor UX. The app uses only the ConfirmDialog. | Remove the `window.confirm` in OverrideList. |
| B4 | `frontend/src/pages/LiveMonitorPage.jsx:9-18` (`QUICK_PERIODS`) | Afternoon quick-jump times are 12-hour strings used as 24-hour times (`'01:25'`, `'02:15'`, `'03:00'`), and the labels don't match the canonical periods (e.g. "P4 (12:10)"; P4 is 11:30). | "Jump to P5/P6/P7" observes 1–3 AM, so the radar shows nothing. | Use `13:25`, `14:15`, `15:00` and labels from the period grid. The app copies the labels but uses 24-hour times (see differences below). |
| B5 | `frontend/src/pages/LiveMonitorPage.jsx:25-27,68,133` and `backend/src/utils/dates.js` (`todayAsIsoDate`) | "Today" is computed with `toISOString()` (UTC). Between 00:00 and 05:30 IST the date is still yesterday's. | Live monitor and the server's default `date` are off by one day for 5.5 hours each night. The **CR dashboard's "Today’s Class Timetable"** and the 7-day override window (`cr.controller.js` → `todayAsIsoDate()`) show the previous day's schedule between 00:00 and 05:30 IST (seen on the emulator at 01:12 IST Tuesday: it showed Monday). | Use an `Asia/Kolkata` date in `dates.js`. Where the app controls the date it sends an explicit IST date; the CR dashboard's "today" comes from the server, so the app shows what the server returns. |
| B7 | `frontend/src/pages/AllTimetablesPage.jsx:365` | `formatDefaultTheoryRoom()` already returns "Room 1302", and the JSX prefixes another "Room ", so section cards read **"Room Room 1302"**. | Cosmetic. | Render `{theoryRoom}` without the prefix. |
| B8 | `frontend/src/admin/FacultyManagement.jsx` (`handleSave`) + `backend/src/validators/faculty.schema.js` | The form sends `email: ""` when Email is blank, but the schema is `z.string().email().nullable().optional()`, so `""` fails. | **Add Faculty / Edit Faculty fails with "Invalid faculty data" whenever Email is empty** (reproduced with the exact web payload via curl). | Send `null` for blank email on the web, or let the schema accept `""` (as `safeHttpUrl` already does). |
| B6 | `frontend/src/pages/LiveMonitorPage.jsx:691` | `<div style="display:contents">` inside `<tbody>`. | Invalid table markup (React warning); renders in current browsers. | Use `<Fragment>`. |

## Environment notes

- Node, JDK and the Android SDK were not installed on the dev machine. They were installed user-locally (`~/.local/opt/node`, `~/.local/opt/jdk17`, `~/Android/Sdk`).
- Local backend DB: a dedicated container `timetable_pg` (port 5433, DB `timetable_dev`). The schema was created with `prisma db push` and the existing migrations were marked applied because of B1. Seeding used an out-of-repo wrapper that defines `globalThis.options` to get past B2.

## Intentional differences from the web

| Screen / component | Difference | Reason |
|---|---|---|
| Fonts | Display text uses Android `serif` (Noto Serif) instead of Georgia; body uses Roboto instead of Segoe UI. | The web loads no web fonts; Georgia and Segoe UI are proprietary system fonts that cannot be bundled. |
| Navbar | Header plus dropdown menu; adds a **Settings** link. | This is the web's own ≤768px hamburger layout. Settings is a mobile-only screen. |
| Login | The **Faculty Login** screen uses the Administrator copy. | The web's "Faculty Login" link opens the admin login page, so the copy is kept identical. |
| Login | Pressing Enter in Username moves focus to Password. | Mobile keyboard UX. |
| Sticky headers | Opaque paper background instead of 96% opacity + backdrop blur. | No cheap backdrop blur in RN; translucency without blur made content bleed through. |
| Weekly grid | Lab and multi-period slots render as **one merged cell** ("2 periods · 09:00–10:40"). The web repeats the slot in every column it covers. | Requested in the brief. Easier to read on a narrow screen. |
| Weekly grid | The day column is frozen, the period header row stays fixed while scrolling (sticky), and the grid auto-scrolls to the current period. Today's in-session cell gets a saffron outline and a "Now" badge. | Requested in the brief (fixed header, current-period highlight). |
| Weekly grid / day list | Cells also show room and Batch B faculty where present. | Phone users cannot hover for the web's `title` tooltips. |
| Faculty details | Bottom sheet; adds Room and Batch B rows; email opens the mail app. | The web already uses a bottom sheet below 600px. |
| Catalogue | Year rows are stacked cards instead of a 2-column table. Section cards show "Room 1302" (not "Room Room 1302", B7). | Narrow screens. |
| Date/time inputs | Native Android date/time pickers; the CR form's `<datalist>` becomes tappable time chips (tap = start, long-press = end). | No native `datalist` on Android. |
| CR override form | Adds **Batch B Faculty** and **Room** fields. | Requested in the brief. The backend already accepts both (`createOverrideSchema`). |
| CR override delete | One confirmation (the dialog). | The web asks twice (B3). |
| Settings screen | New, mobile-only: saved class, push and reminder toggles, sync now, add widget, API environment (dev builds only), sign out. | Requested in the brief. |
| Faculty form (admin) | Blank optional fields are sent as `null`, and backend field errors are appended to the message. | The web fails on a blank email (B8). |
| Slot / designer clash errors | Every clash returned by the backend is listed under the message. | "Show clash errors clearly" (brief). The web shows only the first message. |
| Pickers inside sheets | Rendered as an overlay inside the sheet rather than a nested Modal. | Nested Modals don't draw on Android. |
| Time basis | "Today", the current period and dates the app sends are always IST (`Asia/Kolkata`). | Requested in the brief. The web uses the browser's local time. |

## Phase 7 notes (notifications, offline, widget)

| Topic | Note |
|---|---|
| Push | Needs an EAS project ID (`EAS_PROJECT_ID` / `extra.eas.projectId`) and FCM V1 credentials uploaded to Expo. Without them the app reports "unconfigured" in Settings; everything else (reminders, widget, offline) still works. Backend sending is fire-and-forget and can be turned off with `PUSH_NOTIFICATIONS_DISABLED=true`. |
| Who gets pushes | A CR override create/delete notifies devices subscribed to that class plus the override's faculty, its Batch B faculty, and the faculty of the recurring slots it replaces (via the faculty linked to a signed-in faculty device). A designer publish notifies devices subscribed to that class. |
| Reminders | Scheduled as `DATE` notifications 5 minutes before each teaching session in the next ~7 days (≤60 at a time) and rescheduled on every sync (launch, foreground, every 15 min, saved-class/setting/session change). Android delivers them as **inexact** alarms (the OS may delay them by up to a few minutes). Exact alarms need `SCHEDULE_EXACT_ALARM`, which is denied by default on Android 14+ and restricted on Play. |
| Offline | Only the saved class (day + this/next week), the faculty schedule and the class list are persisted. Other classes need a connection. "Offline · last updated <time>" shows the last successful sync. |
| Widget | Renders from a snapshot saved after each sync. Android refreshes it at most every 30 minutes (`updatePeriodMillis` minimum) and the app also refreshes it after each sync, so "Now" can lag by up to 30 min when the app hasn't run. Settings has an "Add widget to home screen" button (`requestPinWidget`). |
| Fixed during QA (mobile code) | On first launch, push registration and reminder scheduling requested notification permission concurrently; one request never resolved and wedged all later syncs. Fixed by sharing one permission request and adding a 90 s timeout to the sync lock. |
