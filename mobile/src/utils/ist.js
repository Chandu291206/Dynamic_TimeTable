/**
 * India Standard Time helpers. The college runs on IST (UTC+05:30, no DST), so "now", "today" and the
 * current period are computed in IST regardless of the phone's own timezone setting.
 * Implemented with plain arithmetic (no Intl timeZone support required from Hermes).
 */
export const IST_OFFSET_MINUTES = 330;

/** A Date whose UTC fields read as IST wall-clock fields. Never display it with local getters. */
export function istWallClock(now = new Date()) {
  return new Date(now.getTime() + IST_OFFSET_MINUTES * 60000);
}

const pad = (n) => String(n).padStart(2, '0');

/** YYYY-MM-DD for the IST calendar day. */
export function todayIsoIST(now = new Date()) {
  const w = istWallClock(now);
  return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}`;
}

/** Minutes since IST midnight. */
export function istMinutesNow(now = new Date()) {
  const w = istWallClock(now);
  return w.getUTCHours() * 60 + w.getUTCMinutes();
}

/** "HH:MM" in IST. */
export function istTimeString(now = new Date()) {
  const w = istWallClock(now);
  return `${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}`;
}

/** "HH:MM:SS" in IST (Live Monitor clock, matching toLocaleTimeString('en-GB')). */
export function istClockString(now = new Date()) {
  const w = istWallClock(now);
  return `${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}:${pad(w.getUTCSeconds())}`;
}

/** JS weekday (0 = Sunday) for an ISO date string, calendar-only (timezone independent). */
export function weekdayOfIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Timetable day index used by the backend: 0 = Monday … 5 = Saturday, 6 = Sunday. */
export function timetableDayOfIso(iso) {
  const js = weekdayOfIso(iso);
  return js === 0 ? 6 : js - 1;
}

/** Shift an ISO date by whole days (calendar arithmetic). */
export function shiftIsoDate(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Convert an IST calendar date + "HH:MM" into an absolute Date (for scheduling reminders). */
export function istDateTimeToDate(iso, hhmm) {
  const [y, m, d] = iso.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - IST_OFFSET_MINUTES * 60000);
}

/** Monday (ISO) of the week containing iso; Sunday belongs to the preceding week (same as backend). */
export function mondayOfIso(iso) {
  const js = weekdayOfIso(iso);
  const diff = js === 0 ? -6 : 1 - js;
  return shiftIsoDate(iso, diff);
}
