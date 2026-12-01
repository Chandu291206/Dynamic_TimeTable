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

`mobile/.env` (gitignored; `EXPO_PUBLIC_*` values are compiled into the JS bundle):

| Variable               | Purpose                                                                                                                                                            | Default                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL`  | Backend base URL **including `/api`**                                                                                                                              | `http://10.0.2.2:5000/api` (Android emulator → your computer) |
| `APP_VARIANT`          | `development` / `preview` / `production`. Set per profile in `eas.json`. Controls the package suffix and whether cleartext HTTP is allowed (**development only**). | `development`                                                 |
| `EAS_PROJECT_ID`       | Expo project ID (from `eas init`). **Required for push notifications.**                                                                                            | —                                                             |
| `GOOGLE_SERVICES_JSON` | Path to Firebase `google-services.json` (FCM). Optional for local dev.                                                                                             | —                                                             |

Backend (`backend/.env`, see `backend/.env.example`), optional:

| Variable                      | Purpose                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------- |
| `EXPO_ACCESS_TOKEN`           | Only needed if you enable "Enhanced security for push notifications" in Expo |
| `PUSH_NOTIFICATIONS_DISABLED` | `true` turns off all push sends                                              |

Apply the new backend migration once: `cd backend && npx prisma migrate deploy` (adds the `DeviceToken` table).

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

Before building, check `EXPO_PUBLIC_API_URL` in `eas.json` (`preview` and `production` point to the Render backend used by the website build).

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
