# GRIET Timetables — Android app

React Native (Expo SDK 58, Expo Router, JavaScript) version of the Dynamic_TimeTable website. It covers every role (public, CR, Faculty, HOD, Admin), plus push notifications, class reminders, offline viewing and a home-screen widget.

- Android package: `in.ac.griet.timetable` (development builds: `in.ac.griet.timetable.dev`, so both can be installed together)
- Deep-link scheme: `griettimetable://` (e.g. `griettimetable://timetable/1`)
- Related docs: [MIGRATION_MAP.md](MIGRATION_MAP.md) (web → app mapping), [NOTES.md](NOTES.md) (bugs found in the web/backend, intentional differences), [QA_CHECKLIST.md](QA_CHECKLIST.md)

---

## 1. Prerequisites

| Tool        | Version                                                                             | Notes                                          |
| ----------- | ----------------------------------------------------------------------------------- | ---------------------------------------------- |
| Node.js     | 20 LTS or newer (tested on 24)                                                      |                                                |
| JDK         | 17                                                                                  | Only for local native builds                   |
| Android SDK | platform 37, build-tools 37, NDK 27.1, an emulator image (API 35/36, _Google APIs_) | Android Studio installs these. On CI, use EAS. |
| Backend     | `../backend` running on port 5000                                                   | See the root README                            |

The app needs a **development build** (dev client), not Expo Go, because the widget and notifications are native modules.

```bash
cd mobile
npm install
cp .env.example .env      # then edit, see below
```

## 2. Environment variables

> **The app talks only to the Express API.** It never connects to Supabase or Postgres and contains no Supabase URL or key. Anything in `EXPO_PUBLIC_*` is visible to anyone who unpacks the APK, so never put a secret there.

`mobile/.env` (gitignored; `EXPO_PUBLIC_*` values are compiled into the JS bundle):

| Variable               | Purpose                                                                                                                                                                      | Default                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`  | Express backend base URL **including `/api`**. In preview/production builds it must be the HTTPS backend URL (see [§10](#10-hosting-the-backend)), **never a Supabase URL**. | `http://10.0.2.2:5000/api` (Android emulator → your computer) |
| `APP_VARIANT`          | `development` / `preview` / `production`. Set per profile in `eas.json`. Controls the package suffix and whether cleartext HTTP is allowed (**development only**).           | `development`                                                 |
| `EAS_PROJECT_ID`       | Expo project ID (from `eas init`). **Required for push notifications.**                                                                                                      | —                                                             |
| `GOOGLE_SERVICES_JSON` | Path to Firebase `google-services.json` (FCM). Optional for local dev.                                                                                                       | —                                                             |

Backend (`backend/.env`, see `backend/.env.example`):

| Variable                      | Purpose                                                                                                                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | Used by the running API. **Local:** your local Postgres. **Production (Supabase):** the _transaction pooler_ URL, port 6543, with `?pgbouncer=true`.                              |
| `DIRECT_URL`                  | Used by the Prisma CLI for migrations. **Local:** the same URL as `DATABASE_URL`. **Production:** the _direct_ connection, port 5432. Required by `prisma migrate deploy/status`. |
| `EXPO_ACCESS_TOKEN`           | Optional. Only needed if you enable "Enhanced security for push notifications" in Expo                                                                                            |
| `PUSH_NOTIFICATIONS_DISABLED` | Optional. `true` turns off all push sends                                                                                                                                         |

**Local development only uses a local Postgres.** Never point a dev or test run at Supabase: no `prisma migrate dev`, `migrate reset`, `db push`, seed or `npm test` against it. To create the new `DeviceToken` table **locally**: `cd backend && npx prisma migrate deploy` (with `DATABASE_URL`/`DIRECT_URL` pointing at localhost). For production, follow [§11](#11-deploying-backend-changes-to-supabase); don't run it yourself against Supabase from a dev machine.

## 3. Run on the Android emulator

```bash
# terminal 1: backend
cd backend && npm run dev

# terminal 2: build + install the dev client once (or after adding native modules)
cd mobile
npx expo run:android            # prebuild + gradle + install + start Metro

# afterwards, only JS changes:
npx expo start --dev-client
```

The emulator reaches your computer at `10.0.2.2`, which is the default API URL. Demo logins after `npm run prisma:seed`: admin `admin / admin123`, CR `cr1 / crpass`. Create Faculty/HOD accounts in **Admin Console → Manage Accounts**.

## 4. Run on a real phone

1. Put the phone and your computer on the same Wi-Fi.
2. Set `EXPO_PUBLIC_API_URL=http://<computer-LAN-IP>:5000/api` in `.env`. Only development builds allow plain HTTP; preview and production require HTTPS.
3. Enable USB debugging, plug in, then run `npx expo run:android --device`. Alternatively, install a `development` EAS build (step 6) and scan the QR code from `npx expo start --dev-client`.
4. If the backend's CORS rejects the app, check `FRONTEND_URL`. Requests without an `Origin` header (the app) are already allowed.

## 5. Push notifications (Expo Push Service + FCM)

The app registers its Expo push token with `POST /api/devices/register` (saved class + signed-in user). The backend sends through Expo when a CR creates or deletes an override (class devices + affected faculty) and when an admin publishes a designer draft (class devices).

One-time setup:

1. `npm i -g eas-cli` (or use `npx eas-cli@latest`), then run `eas login` and, in `mobile/`, `eas init`. Put the printed project ID in `EAS_PROJECT_ID` (or let `eas init` write `extra.eas.projectId`).
2. In the [Firebase console](https://console.firebase.google.com/), create a project and add an Android app with package `in.ac.griet.timetable` (and `in.ac.griet.timetable.dev` for dev builds). Download `google-services.json` into `mobile/` (it is gitignored) and set `GOOGLE_SERVICES_JSON=./google-services.json`. For EAS builds, upload it as a file secret: `eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json`.
3. In Firebase → Project settings → Service accounts, generate a private key (JSON). Upload it to Expo with `eas credentials` → Android → _Google Service Account Key for Push Notifications (FCM V1)_. **Never commit this file.**
4. Rebuild the app (native config changed). In **Settings** the push status should change to `registered`.
5. Test: save a class, then as `cr1` create an override for that class. The phone gets "Timetable change"; tapping it opens that date.

Until steps 1–3 are done, Settings shows `unconfigured`. Reminders, the widget and offline mode don't depend on push.

## 6. Builds (EAS)

`eas.json` profiles:

| Profile       | Output                                                                     | Use                |
| ------------- | -------------------------------------------------------------------------- | ------------------ |
| `development` | Debug APK with dev client (`in.ac.griet.timetable.dev`, cleartext allowed) | Daily development  |
| `preview`     | Installable release APK (HTTPS API)                                        | Share with testers |
| `production`  | AAB for the Play Store, auto-incremented versionCode                       | Release            |

```bash
eas build --profile development --platform android
eas build --profile preview --platform android      # download & install the .apk
eas build --profile production --platform android   # .aab
```

Before building, check `EXPO_PUBLIC_API_URL` in `eas.json`. `preview` and `production` currently point to `https://timetable-backend-hjhq.onrender.com/api`, the HTTPS Express backend the website already uses. If the backend moves, change both values (see [§10](#10-hosting-the-backend)). It must never be a Supabase URL.

Local release APK without EAS: `npx expo prebuild -p android && cd android && ./gradlew assembleRelease`. This uses the debug keystore, so it's for testing only.

## 7. Play Store release

1. **Signing:** let EAS create and manage the upload keystore (`eas credentials` → Android → Keystore → _Generate new_). Download a backup and store it in a password manager. If you use your own keystore, keep the `.jks` and passwords outside the repo; `*.jks` and `*.keystore` are gitignored.
2. Create the app in [Google Play Console](https://play.google.com/console): name "GRIET Timetables", package `in.ac.griet.timetable`, and enrol in Play App Signing.
3. Complete the store listing (icon 512×512 from `assets/icon.png`, feature graphic, screenshots), content rating, target audience, privacy policy URL. **Data safety:** the app stores a login token and an anonymous push token on the server, linked to a class or user; no other personal data is collected.
4. `eas build --profile production -p android`, then `eas submit -p android --profile production` (needs a Google Play service-account JSON with release permissions; uploads to the _internal_ track as a draft, see `submit` in `eas.json`). Alternatively, upload the `.aab` manually.
5. Promote internal → closed testing → production in Play Console.

Permissions declared: `POST_NOTIFICATIONS`, `INTERNET`, plus what expo-notifications needs to restore reminders after reboot. Audio recording is explicitly blocked.

## 8. Scripts & checks

```bash
npm test            # Jest + React Native Testing Library (utils, parity with web, screens)
npm run lint        # ESLint (expo config + prettier)
npx expo-doctor     # dependency/config health
npm run format      # Prettier
```

`src/__tests__/shared-parity.test.js` fails if the files copied from the web (`src/shared/*`, API modules) drift from `frontend/`.

## 9. Project layout

```
mobile/
  index.js                 entry: registers the widget task handler, then expo-router
  app.json / app.config.js Expo config (+ variant logic: package suffix, cleartext)
  eas.json                 build profiles
  src/app/                 screens (Expo Router): index, timetables, timetable/[classId],
                           *-login, cr/, faculty/, admin/ (index tabs, designer, live-monitor), settings
  src/admin/               admin tab modules (faculty, subjects, classes, slots, logs, accounts, designer)
  src/components/          UI primitives & shared components (grid, matrix, sheets, toast, …)
  src/api/                 API client (mirrors frontend/src/api)
  src/shared/              framework-free utils copied verbatim from the web
  src/utils/               IST time, formatting, timetable/schedule/designer helpers, storage
  src/lib/                 auth, query client, notifications, background sync
  src/widget/              home-screen widget
  src/theme/               design tokens from App.css / index.css
```

## 10. Hosting the backend

Phones reach the **Express API** over **HTTPS**. The API is the only thing that talks to Supabase/Postgres. Production and preview builds disable cleartext HTTP, so the backend needs a valid TLS certificate (no self-signed certificates).

```
Android app ──HTTPS──▶ Express API (Render / VPS) ──Prisma (pooled, 6543)──▶ Supabase Postgres
                                                  └─prisma migrate deploy (direct, 5432, run by you)
```

**Current setup:** the website's production build already calls `https://timetable-backend-hjhq.onrender.com` (`frontend/src/api/client.js`). On 1 Dec 2026, `GET /api/health` there returned `200`, a valid certificate, and `"database":"connected"`. The app's `preview`/`production` profiles use the same host. The first request took about 24 s because the free instance was asleep. The app allows 45 s per request and retries, but for a good experience use an **always-on instance** (a paid Render instance, or a VPS).

Requirements for whichever host you use:

1. **HTTPS** with a public certificate: Render/Railway/Fly provide this automatically. On a VPS use Nginx + Let's Encrypt (`deploy/nginx`, `deploy/README.md`).
2. **Environment** on the host:
   - `DATABASE_URL`: the Supabase _transaction pooler_ URL (`…pooler.supabase.com:6543/postgres?pgbouncer=true`).
   - `DIRECT_URL`: the Supabase direct URL (`db.<ref>.supabase.co:5432`). It's needed only where migrations run. Supabase's direct host is IPv6-only unless you have the IPv4 add-on. If the machine running migrations has no IPv6, use the _Session pooler_ string (port 5432 on `pooler.supabase.com`) as `DIRECT_URL` instead.
   - `JWT_SECRET`: 32+ random characters.
   - `NODE_ENV=production`.
   - `FRONTEND_URL`: the website origin(s). The app sends no `Origin` header, so CORS doesn't block it.
   - Optional: `EXPO_ACCESS_TOKEN`, `PUSH_NOTIFICATIONS_DISABLED`.
3. **Region:** put the API close to the Supabase project's region to keep query latency low.
4. **Health check:** `GET https://<host>/api/health` should return `200` with `"database":"connected"`.
5. **Point the app at it:** in `eas.json` set `EXPO_PUBLIC_API_URL` to `https://<host>/api` for `preview` and `production`, then rebuild. `EXPO_PUBLIC_*` is baked in at build time, so changing the host needs a new build (or an EAS Update).

**Verified pooler compatibility (locally, on 1 Dec 2026):** PgBouncer 1.26 in **transaction mode** (what Supabase's 6543 pooler provides) in front of Postgres 16, `DATABASE_URL` with `?pgbouncer=true`, pool size 5:

- The full backend suite passed (150 tests: 144 pass, 6 skipped, 0 fail).
- The designer/slot clash lock `pg_advisory_xact_lock` serialized two concurrent transactions: the second acquired it only after the first committed.
- 8 concurrent clashing slot creates produced exactly 1 success and 7 `409 CLASH_DETECTED`.

Interactive `prisma.$transaction` and transaction-scoped advisory locks work through the pooler. The app uses no session-level features (`SET`, `LISTEN`, session locks). This was tested against PgBouncer, not Supabase's own pooler (Supavisor); do the smoke test in §11 after deploying.

## 11. Deploying backend changes to Supabase

The mobile release adds **one additive migration**, `backend/prisma/migrations/20261201000000_device_tokens` (a new `DeviceToken` table plus indexes, no foreign keys, nothing existing changed), and new code (`/api/devices/*`, push service, `expo-server-sdk`). **It has not been applied to production.** Run these steps yourself.

> ⚠️ Don't use `deploy/deploy.sh` / `deploy.ps1` / the `npm run prisma:migrate` script for this. They run `prisma migrate dev`, which is a development command that can offer to reset the database (NOTES.md B12). Never run `migrate dev`, `migrate reset`, `db push` or the seed against Supabase.

Run these from a trusted machine with the repo checked out at the release commit:

```bash
cd backend
npm ci

# 1. Use the production connection strings only in this shell (don't save them to a file in the repo).
export DATABASE_URL='postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true'
export DIRECT_URL='postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres'   # or the Session pooler URL if you have no IPv6

# 2. Back up first: Supabase Dashboard → Database → Backups, and/or a dump through the DIRECT connection:
pg_dump "$DIRECT_URL" --format=custom --file=pre-device-tokens.dump

# 3. Read-only checks: what does Prisma think is pending, and what SQL would it run?
npx prisma migrate status
#   Expected: exactly one pending migration: 20261201000000_device_tokens
npx prisma migrate diff --from-url "$DIRECT_URL" --to-schema-datamodel prisma/schema.prisma --script
#   Expected: only CREATE TABLE "DeviceToken" ... and its 4 CREATE INDEX statements.
#   STOP if status shows other pending/failed migrations, "drift", or a database without a
#   _prisma_migrations table, or if the diff contains anything else (ALTER/DROP). The existing
#   migration history has a known gap (NOTES.md B1), so this needs reviewing before going further.

# 4. Apply (Prisma uses DIRECT_URL for this):
npx prisma migrate deploy

# 5. Verify
npx prisma migrate status          # "Database schema is up to date!"
psql "$DIRECT_URL" -c '\d "DeviceToken"'
```

Then:

6. **Deploy the backend code** (it includes the new `expo-server-sdk` dependency) to the host from §10. Add `DIRECT_URL` to the host's environment as well, because `prisma migrate deploy/status` fail without it (P1012). The running API doesn't need it. Apply the migration (step 4) **before** deploying the code. If you do it the other way round, the device endpoints return 500 until the table exists; notifications are fire-and-forget and never break other requests.
7. **Smoke test:**
   - `curl https://<host>/api/health` should return 200 with database connected.
   - `curl -X POST https://<host>/api/devices/register -H 'content-type: application/json' -d '{"token":"x","platform":"android"}'` should return **400** (validation), not 404 or 500.
   - In a preview build: Settings → push status `registered` (needs §5), then create a CR override and confirm the notification arrives.
8. **Rollback:** redeploy the previous backend code. The `DeviceToken` table can stay; nothing else uses it. Dropping it is a destructive step. Don't do it without a backup and a deliberate decision.
