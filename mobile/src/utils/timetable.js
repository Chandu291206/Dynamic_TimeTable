/**
 * Framework-free timetable logic ported from the web components:
 *  - lunch detection        ← components/TimetableCell.jsx, components/WeeklyTimetableGrid.jsx
 *  - effective period list   ← components/WeeklyTimetableGrid.jsx
 *  - slot ↔ period matching  ← WeeklyTimetableGrid.jsx / pages/FacultyDashboard.jsx
 *  - current period          ← components/TimetableGrid.jsx
 * plus mobile additions: lab span merging, now/next (widget + reminders).
 */
import { timeToMinutes as strictTimeToMinutes } from '../shared/time.js';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Lenient HH:MM → minutes (TimetableGrid's local helper). Returns -1 when invalid. */
export function toMinutes(timeStr) {
  if (!timeStr || !String(timeStr).includes(':')) return -1;
  const strict = strictTimeToMinutes(timeStr);
  if (strict !== null) return strict;
  const [h, m] = String(timeStr).split(':').map((n) => parseInt(n, 10));
  return Number.isNaN(h) || Number.isNaN(m) ? -1 : h * 60 + m;
}

/** TimetableCell: a slot is a lunch/break cell. */
export function isLunchSlot(slot) {
  if (!slot) return false;
  return Boolean(
    slot.isBreak ||
      slot.subject?.isBreak ||
      slot.subject?.code === 'LUNCH' ||
      slot.subject?.name?.trim().toUpperCase() === 'LUNCH'
  );
}

const DEFAULT_PERIODS = (lunchStart, lunchEnd) => [
  { startTime: '09:00', endTime: '09:50', period: 1 },
  { startTime: '09:50', endTime: '10:40', period: 2 },
  { startTime: '10:40', endTime: '11:30', period: 3 },
  { startTime: '11:30', endTime: '12:20', period: 4 },
  { startTime: lunchStart, endTime: lunchEnd, period: 'LUNCH', isLunch: true },
  { startTime: '12:55', endTime: '13:45', period: 5 },
  { startTime: '13:45', endTime: '14:35', period: 6 },
  { startTime: '14:35', endTime: '15:25', period: 7 },
];

export function lunchWindow(weeklyData) {
  const lunchHours = weeklyData?.class?.working_hours?.lunch || '12:20-12:55';
  const [lunchStart, lunchEnd] = lunchHours.split('-');
  return { lunchStart, lunchEnd };
}

/** WeeklyTimetableGrid's isLunchPeriod. */
export function isLunchPeriod(p, lunchStart = '12:20', lunchEnd = '12:55') {
  if (!p) return false;
  if (p.isLunch || p.isBreak || p.period === 'LUNCH') return true;
  if (p.startTime === lunchStart && p.endTime === lunchEnd) return true;
  if (p.startTime === '12:20' && (p.endTime === '12:55' || p.endTime === '13:00')) return true;
  return false;
}

/** WeeklyTimetableGrid's effectivePeriods (inserts lunch if missing, sorted by start time). */
export function buildEffectivePeriods(weeklyData) {
  const { lunchStart, lunchEnd } = lunchWindow(weeklyData);
  const periods = weeklyData?.periods || [];
  const base = periods.length > 0 ? [...periods] : DEFAULT_PERIODS(lunchStart, lunchEnd);
  const hasLunch = base.some(
    (p) =>
      p.isLunch ||
      p.period === 'LUNCH' ||
      (p.startTime === lunchStart && p.endTime === lunchEnd) ||
      (p.startTime === '12:20' && p.endTime === '12:55')
  );
  if (!hasLunch && lunchStart && lunchEnd) {
    base.push({ startTime: lunchStart, endTime: lunchEnd, period: 'LUNCH', isLunch: true });
  }
  return [...base]
    .filter((p) => p.startTime && p.endTime)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((p) => ({ ...p, isLunch: isLunchPeriod(p, lunchStart, lunchEnd) }));
}

/** WeeklyTimetableGrid's slot ↔ period predicate (non-lunch slot covering this period). */
export function slotCoversPeriod(slot, period) {
  return (
    !slot.subject?.isBreak &&
    slot.subject?.code !== 'LUNCH' &&
    slot.subject?.name?.trim().toUpperCase() !== 'LUNCH' &&
    (slot.startTime === period.startTime || (slot.startTime <= period.startTime && slot.endTime >= period.endTime))
  );
}

/**
 * Build one matrix row for a day. Consecutive periods covered by the same slot (a lab) are merged
 * into one cell with `span` > 1. Lunch periods stay their own column.
 * Returns [{ type: 'lunch'|'empty'|'slot', span, startIndex, period, slot? }]
 */
export function buildDayRow(daySlots = [], effectivePeriods = []) {
  const cells = [];
  effectivePeriods.forEach((period, idx) => {
    if (period.isLunch) {
      cells.push({ type: 'lunch', span: 1, startIndex: idx, period });
      return;
    }
    const slot = daySlots.find((s) => slotCoversPeriod(s, period));
    if (!slot) {
      cells.push({ type: 'empty', span: 1, startIndex: idx, period });
      return;
    }
    const prev = cells[cells.length - 1];
    if (prev && prev.type === 'slot' && prev.slot === slot && prev.startIndex + prev.span === idx) {
      prev.span += 1;
      return;
    }
    cells.push({ type: 'slot', span: 1, startIndex: idx, period, slot });
  });
  return cells;
}

/** TimetableGrid: whether a slot is in session at `minutes` (IST minutes since midnight). */
export function isSlotCurrent(slot, minutes) {
  const start = toMinutes(slot?.startTime);
  const end = toMinutes(slot?.endTime);
  return start !== -1 && end !== -1 && minutes >= start && minutes < end;
}

/**
 * Current and next teaching slot for a list of (already override-merged) slots of one day.
 * Breaks are reported as `current` (so the widget can say "Lunch") but never as `next`.
 */
export function computeNowNext(slots = [], minutes) {
  const sorted = [...slots].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  const current = sorted.find((s) => isSlotCurrent(s, minutes)) || null;
  const next = sorted.find((s) => toMinutes(s.startTime) > minutes && !isLunchSlot(s)) || null;
  return { current, next };
}

/** FacultyDashboard's periods (canonical, else derived from slots). */
export function facultyPeriods(data) {
  const base = data?.periods || [];
  if (base.length > 0) return base;
  const map = new Map();
  for (const s of data?.slots || []) {
    const key = `${s.startTime}-${s.endTime}`;
    if (!map.has(key)) map.set(key, { startTime: s.startTime, endTime: s.endTime });
  }
  return Array.from(map.values()).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** FacultyDashboard's slotLookup: "day|startTime" → slots[]. */
export function facultySlotLookup(data, periods) {
  const map = new Map();
  for (const p of periods) {
    for (let day = 0; day < 6; day++) {
      const matching = (data?.slots || []).filter(
        (s) => s.day === day && (s.startTime === p.startTime || (s.startTime <= p.startTime && s.endTime >= p.endTime))
      );
      if (matching.length > 0) map.set(`${day}|${p.startTime}`, matching);
    }
  }
  return map;
}

/**
 * Faculty day row with lab merging: consecutive periods whose slot lists are identical are merged.
 * Returns [{ span, startIndex, slots }].
 */
export function buildFacultyDayRow(day, periods, lookup) {
  const cells = [];
  periods.forEach((p, idx) => {
    const slots = lookup.get(`${day}|${p.startTime}`) || [];
    const key = slots.map((s) => s.id).join(',');
    const prev = cells[cells.length - 1];
    if (prev && key && prev.key === key && prev.startIndex + prev.span === idx) {
      prev.span += 1;
      return;
    }
    cells.push({ span: 1, startIndex: idx, slots, key, period: p });
  });
  return cells;
}

/** Faculty slots for a given timetable day, as a "today" list. */
export function facultySlotsForDay(data, day) {
  return (data?.slots || []).filter((s) => s.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** Initials for avatars (FacultyAvatar.initials). */
export function initials(name) {
  return (name || 'TBA')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

/** CR OverrideForm validation, same messages as the web. `dateIso` is YYYY-MM-DD. */
export function validateOverrideForm({ date, startTime, endTime }) {
  const errors = {};
  if (!date) {
    errors.date = 'Date is required.';
  } else {
    const [y, m, d] = date.split('-').map(Number);
    if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0) {
      errors.date = 'Sundays have no teaching slots to override.';
    }
  }
  if (!startTime) errors.startTime = 'Start time is required.';
  if (!endTime) errors.endTime = 'End time is required.';
  if (startTime && endTime && startTime >= endTime) {
    errors.endTime = 'End time must be later than start time.';
  }
  return errors;
}
