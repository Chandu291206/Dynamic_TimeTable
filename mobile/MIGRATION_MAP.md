# Web → React Native Migration Map

Source of truth: `frontend/src` (React 19 + Vite + React Router 7) and `backend/src` (Express 5 + Prisma).
Target: `mobile/` (Expo SDK 58, Expo Router, JavaScript).

API paths below are relative to the API base (`EXPO_PUBLIC_API_URL`, default `http://10.0.2.2:5000/api`).

---

## 1. Routes and screens

| Web route | Web component | RN screen (Expo Router file) | Who can see it | API endpoints |
|---|---|---|---|---|
| `/` | `pages/HomePage.jsx` | `app/(public)/index.jsx` | everyone | `GET /classes` (count), `GET /health` (navbar status) |
| `/timetables` | `pages/AllTimetablesPage.jsx` | `app/(public)/timetables.jsx` | everyone | `GET /classes` |
| `/timetable/:classId` | `pages/TimetablePage.jsx` | `app/(public)/timetable/[classId].jsx` | everyone | `GET /timetable/:id?date=` (day), `GET /timetable/:id/weekly?date=` (week), `GET /faculty/:id/image` (avatars) |
| `/cr/login` | `pages/CRLogin.jsx` | `app/(auth)/cr-login.jsx` | signed out | `POST /auth/login`, `GET /auth/me` |
| `/admin/login` | `pages/AdminLogin.jsx` | `app/(auth)/admin-login.jsx` | signed out | `POST /auth/login`, `GET /auth/me` |
| (navbar "Faculty Login" → `/admin/login`) | `AdminLogin.jsx` | `app/(auth)/faculty-login.jsx` (same component and copy as Admin login, as on the web) | signed out | `POST /auth/login` |
| `/cr/dashboard` | `pages/CRDashboard.jsx` + `components/cr/*` | `app/(cr)/dashboard.jsx` | CR | `GET /cr/dashboard`, `POST /cr/overrides`, `DELETE /cr/overrides/:id` |
| `/faculty/dashboard` | `pages/FacultyDashboard.jsx` | `app/(faculty)/dashboard.jsx` | FACULTY | `GET /faculty/dashboard`, `POST /faculty/scrape-profile` |
| `/admin/dashboard` | `pages/AdminDashboard.jsx` (7 tabs) | `app/(admin)/index.jsx` (tab list) + `app/(admin)/[tab].jsx` | ADMIN, HOD | see §1a |
| `/admin/designer`, `/admin/designer/:classId` | `pages/DesignerPage.jsx` → `admin/TimetableDesigner.jsx` | `app/(admin)/designer/[[...classId]]` → `app/(admin)/designer.jsx?classId=` | ADMIN, HOD | see §1a |
| `/admin/live-monitor`, `/admin/monitor` | `pages/LiveMonitorPage.jsx` | `app/(admin)/live-monitor.jsx` | ADMIN, HOD | `GET /admin/monitor/live?date&time&year`, `GET /admin/monitor/master-matrix?year&day&date` |
| `*` | `PlaceholderPage kind="notFound"` | `app/+not-found.jsx` | everyone | – |
| (new) | – | `app/settings.jsx` | everyone | `POST /devices/register`, `DELETE /devices/:token` (new, additive) |

Role redirects (same as web): ADMIN/HOD → `/(admin)`, CR → `/(cr)/dashboard`, FACULTY → `/(faculty)/dashboard`. Each route group's `_layout.jsx` guards on `user.role`; an unauthenticated user goes to that group's login screen. A wrong role is redirected to its own home, as the web pages do.

### 1a. Admin console tabs

| Tab (web label) | Web module | RN screen | Endpoints |
|---|---|---|---|
| 👥 Faculty Directory | `admin/FacultyManagement.jsx` | `(admin)/faculty.jsx` | `GET/POST /admin/faculty`, `PUT/DELETE /admin/faculty/:id`, `GET /admin/faculty/sync/status`, `POST /admin/faculty/sync`, `POST /admin/faculty/scrape-web`, `POST /admin/faculty/:id/scrape-web`, `GET /admin/faculty/proxy-pdf?url=`, `POST /admin/faculty/extract-pdf-text` |
| 📚 Subjects | `admin/SubjectManagement.jsx` | `(admin)/subjects.jsx` | `GET/POST /admin/subjects`, `PUT/DELETE /admin/subjects/:id` |
| 🏛 Classes | `admin/ClassManagement.jsx` + `UploadExcelModal` + `UploadTimetableModal` | `(admin)/classes.jsx` | `GET/POST /admin/classes`, `PUT/DELETE /admin/classes/:id`, `DELETE /admin/classes/:id/timetable`, `POST /admin/timetable/upload` |
| ⏱ Timetable Slots | `admin/SlotManagement.jsx` | `(admin)/slots.jsx` | `GET /admin/slots?classId=`, `POST /admin/slots`, `PUT/DELETE /admin/slots/:id`, plus classes/subjects/faculty lists |
| 📋 Timetable Logs | `admin/TimetableLogs.jsx` | `(admin)/logs.jsx` | `GET /admin/logs` |
| 🎓 Manage Accounts | `admin/CRManagement.jsx` | `(admin)/accounts.jsx` | `GET/POST /admin/accounts`, `PUT/DELETE /admin/accounts/:id`, `PUT /admin/crs/:id/class` |
| 🎨 Timetable Designer | `admin/TimetableDesigner.jsx` + `DesignerCellEditor.jsx` | `(admin)/designer.jsx` | `GET/POST /admin/designer/drafts`, `GET/DELETE /admin/designer/drafts/:id`, `PUT/DELETE /admin/designer/drafts/:id/cells`, `GET …/availability`, `POST …/validate`, `POST …/publish` |

---

## 2. Components

| Web component | RN component | Notes |
|---|---|---|
| `Navbar.jsx` | `src/components/AppHeader.jsx` + `src/components/NavDrawer.jsx` | Header: "TT" brand mark (saffron block with offset shadow), "Timetable" in display serif, hamburger. The drawer holds the same links and labels (Home, All Timetables, CR Login / Faculty Login, or CR Dashboard / Faculty Dashboard / Admin Console / HOD Console, Sign out) plus the API status pill ("API ready / API offline / API checking"), and adds Settings. This matches the web's own mobile hamburger menu (`.mobile-menu-toggle`). |
| `Footer.jsx` | `src/components/Footer.jsx` | Rendered at the bottom of scrolling public screens. |
| `TimetableGrid.jsx` (day list) | `src/components/TimetableGrid.jsx` | Same two-column ruler + cell layout using the web's <600px rules (100px ruler, 120px min row height). Current period highlighted using IST time. |
| `TimetableCell.jsx` | `src/components/TimetableCell.jsx` | `Pressable`; full-height avatar block on the left, time tag / Now / Override badges, display-serif subject, faculty, ↗ arrow; lunch variant with 🍽️. |
| `WeeklyTimetableGrid.jsx` | `src/components/WeeklyTimetableGrid.jsx` | Banner (AY / class / w.e.f. / theory hall), matrix built from nested `View`s inside a horizontal `ScrollView`. The day column and period header row stay **fixed** (separate frozen column plus a header synced through scroll offsets). Lab slots spanning several periods render **one merged cell** with width = sum of spanned columns. Below the matrix: course & faculty directory, room & lab allocations, almanac cards. |
| `TimetableSkeleton.jsx` | `src/components/TimetableSkeleton.jsx` | Same box sizes; shimmer via Reanimated opacity loop. |
| `FacultyAvatar.jsx` | `src/components/FacultyAvatar.jsx` | `expo-image` with disk cache; same URL rules (`/faculty/:id/image`, else proxy, else initials); sizes small/medium/large/cell. |
| `FacultyDetailsDialog.jsx` | `src/components/FacultyDetailsSheet.jsx` | Bottom sheet; the web already becomes a bottom sheet under 600px (`sheet-in`). Same eyebrow, profile, dt/dd rows, profile link via `Linking`. |
| `Toast.jsx` | `src/components/Toast.jsx` (`ToastProvider`, `useToast`) | Same API (`success/error/warning/info/showToast`), same left-border colours and icons; anchored to the bottom above the safe area. |
| `ConfirmDialog.jsx` | `src/components/ConfirmDialog.jsx` | RN `Modal`; same props/copy; Android back = cancel. |
| `ErrorBoundary.jsx` | `src/components/ErrorBoundary.jsx` | "Reload Page" re-mounts the tree instead of `window.location.reload`. |
| `cr/OverrideForm.jsx` | `src/components/cr/OverrideForm.jsx` | Native date/time pickers (`@react-native-community/datetimepicker`), quick-time chips replacing `<datalist>`, searchable pickers for subject/faculty; **adds Batch B faculty and Room** (already accepted by `POST /cr/overrides`). Same validation messages. |
| `cr/OverrideList.jsx` | `src/components/cr/OverrideList.jsx` | Same card; delete opens the single `ConfirmDialog` (see NOTES: web double-confirms). |
| `admin/*Management.jsx` | `src/admin/*.jsx` | Tables become card lists (one card per row with the same fields and action buttons); add/edit forms become full-height modal sheets. |
| `admin/DesignerCellEditor.jsx` | `src/admin/DesignerCellEditor.jsx` | Bottom sheet: subject picker, span picker (1–3 periods, "[Lab]"), Batch A / Batch B faculty pickers with busy faculty **disabled** and labelled `[BUSY: <class>]` / `[Already Batch A]`, room, Clear Slot / Cancel / Apply & Save, server clash list. |
| `admin/UploadExcelModal.jsx` | `src/admin/UploadExcelModal.jsx` | `expo-document-picker` → `expo-file-system` base64 → `XLSX.read(type:'base64')` → shared converter. "Download JSON" becomes a share sheet (`expo-sharing`). |
| `admin/UploadTimetableModal.jsx` | `src/admin/UploadTimetableModal.jsx` | Document picker for `.json` or paste into a multiline `TextInput`; same preview and validation copy. |
| `<select>` | `src/components/ui/Select.jsx` | Modal list with optional search and disabled options (needed for the designer's busy faculty). |
| `.button` variants | `src/components/ui/Button.jsx` | primary (saffron), secondary, admin (indigo), danger, danger-outline, mini, text-button. |

---

## 3. Browser-only features → RN replacements

| Web feature | Where | RN replacement |
|---|---|---|
| `localStorage` JWT (`tt_auth_token`) | `api/client.js` | `expo-secure-store` (`tt_auth_token`), mirrored in memory for synchronous reads |
| Auth cookie (`credentials: 'include'`) | `api/client.js` | Not used; Bearer header only (backend already supports it) |
| `localStorage` default class (`tt_default_class_id`) | `utils/defaultClass.js` | AsyncStorage key `tt_default_class_id` ("My class"); also drives push subscription, reminders and the widget |
| `sessionStorage` "redirect once to default class" | `HomePage.jsx` | Module-level flag that is reset on cold start |
| IndexedDB / localStorage PDF store | `utils/facultyPdfStorage.js` | `expo-file-system` (`documentDirectory/faculty_pdfs/<id>.pdf`) with the same function names; PDFs are deleted after processing, as on the web |
| `fetch(...).arrayBuffer()` for PDFs | `facultyPdfStorage.js` | `File.downloadFileAsync` / `downloadAsync` with Authorization header |
| `<input type=file>`, drag & drop, `FileReader` | upload modals | `expo-document-picker` + `expo-file-system` |
| `Blob` + `URL.createObjectURL` download | `UploadExcelModal` | write JSON to cache, `expo-sharing` share sheet |
| `window.confirm` | admin modules, `OverrideList`, designer | `ConfirmDialog` |
| `window.history` back | `TimetablePage` | `router.canGoBack() ? router.back() : router.replace('/timetables')` |
| `<a target=_blank>` / `mailto:` | profile links | `Linking.openURL` |
| `<input type=date/time>` | forms, timetable header, live monitor | `@react-native-community/datetimepicker` |
| CSS `:hover` | buttons, cells, nav | `Pressable` pressed state (same colour the web uses on hover) |
| CSS grid / `<table>` | grids, admin tables | Flexbox rows; tables → cards; timetable matrix → fixed-width columns in a horizontal `ScrollView` |
| `position: sticky` header | `TimetablePage`, `AllTimetablesPage` | `stickyHeaderIndices` on the screen `ScrollView` |
| Background paper grid (`linear-gradient` 39px lines) | page backgrounds | `react-native-svg` pattern (`PaperBackground`) |
| Offset solid shadows (`box-shadow: 6px 6px 0 #dfd5c3`) | cards, dialogs | RN New Architecture `boxShadow` style (supported on Android) |
| `backdrop-filter: blur` | dialogs | solid `rgba(23,37,63,.72)` scrim (blur not needed for parity) |
| CSS keyframes (pulse, shimmer, card dealing, slide-in) | many | Reanimated |
| `setInterval` clocks / polling | grids, live monitor | same, paused when the screen loses focus (`useFocusEffect`) or the app is backgrounded (`AppState`) |
| `document.activeElement` focus restore | dialogs | not applicable |
| `Intl.DateTimeFormat('en-IN')` | dates | Hermes supports `Intl`; wrapped in `src/utils/format.js` with IST (`Asia/Kolkata`) |
| `new Date()` local time for "now" | grids, live monitor | IST helpers in `src/utils/ist.js` so the phone's timezone never changes what counts as "now" |
| Vite `/api` proxy, `VITE_API_BASE_URL` | `client.js` | `EXPO_PUBLIC_API_URL` |
| Navbar `GET /api/health` | `Navbar.jsx` | same call in the drawer, plus a NetInfo-driven offline banner |

---

## 4. Design tokens (from `App.css` and `index.css`)

### Colours

| Token | Value | Use |
|---|---|---|
| ink | `#17253f` | text, headings, borders of strong rules, dialog shadow |
| muted | `#5e6673` | secondary text |
| paper | `#f4efe4` | page background (also `body`) |
| paperLight | `#fcf9f1` | cards, inputs, header bar |
| line | `#d4cbbb` | hairlines |
| saffron | `#c65c24` | primary buttons, accents, current period |
| saffronDark | `#943c16` | kicker, links, button border, time tags |
| indigo | `#3d4b8c` | **admin accent** (kicker--admin, button--admin, active admin tab, schedule-state top border) |
| indigoDark | `#2b366a` / hover `#252f5c` | admin button border / pressed |
| success | `#275b48` | today badge, success alerts/toasts |
| danger | `#a43f2e` | errors, danger buttons (`#7b291c` border, `#872c1e` pressed) |
| paper grid line | `#c9baa3` at ~14–20% | background pattern |
| shadow paper | `#ded4c1`, `#dfd5c3`, `#e0d7c7`, `#e6dccb` | offset shadows |
| secondary button | bg `#eae3d4`, border `#baa992`, pressed `#dbd2be` | |
| disabled button | `#a99d8b` | |
| input border | `#9e927f` / `#a99d8b`; input bg `#fffdf8` | |
| override | border `#b94a1b`, text `#8d3615`, bg `#fae6d1`, cell gradient `#f8e1cb → #fff` | |
| elective tag | bg `#eff6ff`, text `#1d4ed8`, border `#bfdbfe` | |
| role tag | bg `#e2e8f8`, text indigo, border `#c2cdf0` | |
| badge-count | bg `#ede4d2`, border `#c9baa3`, text saffronDark | |
| error alert | bg `#fdf2f0`, border `#d99a91`, left danger | |
| success alert | bg `#f1f8f4`, border `#94bba8`, left success | |
| status pill | active `#e2f4ea/#276749/#b7e3ca`; inactive `#fed7d7/#9b2c2c/#feb2b2` | |
| API status dot | ready `#3a8a69`, checking `#a7885d`, error danger | |
| **Live monitor KPI accents** | green `#10b981`, blue `#3b82f6`, purple `#8b5cf6`, amber `#f59e0b` | KPI card left borders; live pulsing dot `#10b981` |
| avatar | bg `#e6ddca`, border `#b0a38f`, cell bg `#ded5c2` | |
| skeleton | `#e7decb` ↔ `#f4eee2` | |
| footer | bg `#e9e1d2`, text `#566070` | |
| scrim | `rgba(23,37,63,0.72)` | dialog backdrop |

### Typography

- Display: `Georgia, 'Times New Roman', serif`, used for h1/h2, subjects, time ruler and the brand. The web loads **no custom or Google fonts**, and Georgia is a proprietary system font that can't be bundled, so the app uses Android's `serif` (Noto Serif). Logged in NOTES.
- Body: `"Segoe UI", Candara, system-ui, sans-serif` → Android system sans (Roboto).
- Weights: 650, 700, 800, 850 (RN maps 650→600 and 850→800 on Android; values kept in theme).
- Sizes (rem → dp at 16px): kicker .76 (12), field-label .83 (13), button .9 (14.4), body 1 (16), lede 1.08 (17), cell subject 1.2 (19, mobile), time-ruler 1.05 (17, mobile), schedule-state h2 2–3.25rem (32 mobile), home h1 3.35rem (54 min), timetable h1 2.75rem (44 min), admin h1 2.4rem (38 min), badges .62–.74 (10–12).
- Letter-spacing: kicker .15em, uppercase labels .05–.13em, display headings −.035 to −.075em.

### Spacing, radii, shadows, breakpoints

- Spacing scale from the CSS: 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40 dp (.25–2.5rem).
- Radii: mostly **0** (buttons, inputs, cards), 2–4px on badges, 999 on pills, 50% on avatars and dots.
- Shadows (offset, no blur): card `6px 6px 0 #dfd5c3` (mobile), panel `10px 10px 0 #e6dccb`, schedule state `9px 9px 0 #dfd5c3`, dialog `10–12px 10–12px 0 #17253f` (mobile sheet `0 -7px 0 #17253f`), brand mark `4px 4px 0 #e9c5a4`, toast `6px 6px 0 rgba(23,37,63,.15)`.
- Breakpoints: 600, 768, 860, 900px. A phone is below 600px, so the app uses the web's `max-width: 599.98px` rules everywhere and the 600–900 rules on tablets (`useWindowDimensions`).
