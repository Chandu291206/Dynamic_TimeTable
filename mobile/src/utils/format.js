/**
 * Date formatting that reproduces the web's Intl('en-IN') output exactly, without depending on
 * Hermes' Intl coverage. Reference outputs (Chrome/Node ICU):
 *   long   → "Tuesday, 1 December 2026"     ({ weekday:'long', day, month:'long', year })
 *   short  → "1 Dec"                        ({ day, month:'short' })
 *   medium → "1 Dec 2026"                   ({ day, month:'short', year })
 *   list   → "Tue, 1 Dec, 2026"             ({ weekday:'short', day, month:'short', year })
 *   stamp  → "1 Dec 2026, 09:05:07 am"      (logs; hour12)
 */
import { istWallClock } from './ist.js';

const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return { y, m: m - 1, d, wd: dt.getUTCDay() };
}

export function formatDayLong(iso, fallback = '') {
  const p = parts(iso);
  if (!p) return fallback || iso || '';
  return `${DAYS_LONG[p.wd]}, ${p.d} ${MONTHS_LONG[p.m]} ${p.y}`;
}

export function formatDateShort(iso) {
  const p = parts(iso);
  if (!p) return iso || '';
  return `${p.d} ${MONTHS_SHORT[p.m]}`;
}

export function formatDateMedium(iso) {
  const p = parts(iso);
  if (!p) return iso || '';
  return `${p.d} ${MONTHS_SHORT[p.m]} ${p.y}`;
}

export function formatDateList(iso) {
  const p = parts(iso);
  if (!p) return iso || '';
  return `${DAYS_SHORT[p.wd]}, ${p.d} ${MONTHS_SHORT[p.m]}, ${p.y}`;
}

/** WeeklyTimetableGrid's formatEffectiveDate. */
export function formatEffectiveDate(iso) {
  if (!iso) return 'Current Semester';
  return formatDateMedium(iso);
}

/** TimetablePage's formatWeekRange → "Week of 30 Nov – 5 Dec 2026". */
export function formatWeekRange(startIso, endIso) {
  if (!startIso || !endIso) return '';
  return `Week of ${formatDateShort(startIso)} – ${formatDateMedium(endIso)}`;
}

const pad = (n) => String(n).padStart(2, '0');

/** TimetableLogs' formatTimestamp, rendered in IST: "1 Dec 2026, 09:05:07 am". */
export function formatTimestamp(ts) {
  if (!ts) return '—';
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return String(ts);
  const w = istWallClock(date);
  let h = w.getUTCHours();
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${w.getUTCDate()} ${MONTHS_SHORT[w.getUTCMonth()]} ${w.getUTCFullYear()}, ${pad(h)}:${pad(w.getUTCMinutes())}:${pad(w.getUTCSeconds())} ${ampm}`;
}

/** Short "HH:MM" in IST from an ISO timestamp (offline banner, designer "Updated"). */
export function formatTimeOfDay(ts) {
  if (!ts) return '';
  const w = istWallClock(new Date(ts));
  return `${pad(w.getUTCHours())}:${pad(w.getUTCMinutes())}`;
}

/** Live monitor clock sublabel ("Tuesday, 1 Dec 2026"), as toLocaleDateString('en-GB', …). */
export function formatClockDate(now = new Date()) {
  const w = istWallClock(now);
  return `${DAYS_LONG[w.getUTCDay()]}, ${w.getUTCDate()} ${MONTHS_SHORT[w.getUTCMonth()]} ${w.getUTCFullYear()}`;
}

/** Sync status "finishedAt" (web uses toLocaleString()). */
export function formatDateTime(ts) {
  if (!ts) return '';
  return formatTimestamp(ts);
}
