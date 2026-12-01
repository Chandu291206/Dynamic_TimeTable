/** Pure designer helpers ported from admin/DesignerCellEditor.jsx and admin/TimetableDesigner.jsx. */
import { timesOverlap } from '../shared/time.js';

/** Span options (1–3 periods, not past end of day) — same labels as the web. */
export function buildSpanOptions(periods, startTime, fallbackEnd) {
  const idx = periods.findIndex((p) => p.startTime === startTime);
  if (idx < 0) return [{ count: 1, endTime: fallbackEnd || '10:00', label: '1 Period' }];
  const current = periods[idx];
  const options = [];
  for (let count = 1; count <= 3; count++) {
    const target = periods[idx + count - 1];
    if (!target) break;
    options.push({
      count,
      endTime: target.endTime,
      label: count === 1 ? `1 Period (${current.startTime}–${target.endTime})` : `${count} Periods [Lab] (${current.startTime}–${target.endTime})`,
    });
  }
  return options;
}

/** The busy entry for a faculty member overlapping {day,startTime,endTime}, or null. */
export function facultyConflict(busyMap, facultyId, range) {
  if (!facultyId || !busyMap?.[facultyId]) return null;
  for (const b of busyMap[facultyId]) {
    if (b.day === range.day && timesOverlap(range, b)) return b;
  }
  return null;
}

/**
 * Designer grid row: slots start at a period's startTime and span to the period whose endTime matches.
 * Returns [{ startIndex, span, period, slot|null }]
 */
export function buildDesignerRow(daySlots, periods) {
  const cells = [];
  let skipUntil = -1;
  periods.forEach((period, pIdx) => {
    if (pIdx <= skipUntil) return;
    const slot = daySlots.find((s) => s.startTime === period.startTime);
    if (slot) {
      const endIdx = periods.findIndex((p) => p.endTime === slot.endTime);
      let span = 1;
      if (endIdx >= pIdx) {
        span = endIdx - pIdx + 1;
        skipUntil = endIdx;
      }
      cells.push({ startIndex: pIdx, span, period, slot });
    } else {
      cells.push({ startIndex: pIdx, span: 1, period, slot: null });
    }
  });
  return cells;
}

/** Whether a draft slot is reported in the validation clashes (same rule as the web). */
export function isSlotClashing(validation, dayIdx, slot) {
  return (validation?.clashes || []).some((c) => c.day === dayIdx && (c.candidate?.startTime === slot.startTime || c.startTime === slot.startTime));
}

/** Faculty teaching load in a draft (periods per week, courses). */
export function computeFacultyLoad(draft, periods) {
  if (!draft?.slots) return [];
  const countMap = {};
  const add = (id, fac, slot, duration) => {
    if (!countMap[id]) countMap[id] = { id, name: fac?.name || `#${id}`, staffId: fac?.staffId, periods: 0, courses: new Set() };
    countMap[id].periods += duration;
    if (slot.subject?.code) countMap[id].courses.add(slot.subject.code);
  };
  for (const slot of draft.slots) {
    let duration = 1;
    if (periods.length > 0) {
      const s = periods.findIndex((p) => p.startTime === slot.startTime);
      const e = periods.findIndex((p) => p.endTime === slot.endTime);
      if (s >= 0 && e >= s) duration = e - s + 1;
    }
    if (slot.facultyId) add(slot.facultyId, slot.faculty, slot, duration);
    if (slot.batchBFacultyId) add(slot.batchBFacultyId, slot.batchBFaculty, slot, duration);
  }
  return Object.values(countMap).sort((a, b) => b.periods - a.periods);
}
