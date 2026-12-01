import { timeToMinutes, timesOverlap } from '../shared/time';
import { formatDateList, formatDateShort, formatDayLong, formatTimestamp, formatWeekRange } from '../utils/format';
import { istDateTimeToDate, istMinutesNow, mondayOfIso, shiftIsoDate, timetableDayOfIso, todayIsoIST } from '../utils/ist';

describe('shared time utils (web copy)', () => {
  it('converts HH:MM to minutes and rejects bad input', () => {
    expect(timeToMinutes('09:50')).toBe(590);
    expect(timeToMinutes('24:00')).toBeNull();
    expect(timeToMinutes('9:50')).toBeNull();
  });
  it('detects overlaps (half-open intervals)', () => {
    expect(timesOverlap({ startTime: '09:00', endTime: '09:50' }, { startTime: '09:30', endTime: '10:40' })).toBe(true);
    expect(timesOverlap({ startTime: '09:00', endTime: '09:50' }, { startTime: '09:50', endTime: '10:40' })).toBe(false);
  });
});

describe('IST helpers', () => {
  // 2026-11-30T19:42Z is 01:12 IST on Tuesday 1 Dec — the UTC date is still Monday (web bug B5).
  const lateNightUtc = new Date('2026-11-30T19:42:00Z');
  it('uses the IST calendar day, not UTC', () => {
    expect(todayIsoIST(lateNightUtc)).toBe('2026-12-01');
    expect(istMinutesNow(lateNightUtc)).toBe(72);
  });
  it('maps dates to timetable days (Mon=0 … Sat=5, Sun=6)', () => {
    expect(timetableDayOfIso('2026-11-30')).toBe(0);
    expect(timetableDayOfIso('2026-12-05')).toBe(5);
    expect(timetableDayOfIso('2026-12-06')).toBe(6);
  });
  it('shifts dates and finds Monday (Sunday belongs to the previous week)', () => {
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(mondayOfIso('2026-12-03')).toBe('2026-11-30');
    expect(mondayOfIso('2026-12-06')).toBe('2026-11-30');
  });
  it('converts IST wall time to an absolute instant', () => {
    expect(istDateTimeToDate('2026-12-01', '10:35').toISOString()).toBe('2026-12-01T05:05:00.000Z');
  });
});

describe('en-IN formatting matches the web', () => {
  it('formats like Intl en-IN', () => {
    expect(formatDayLong('2026-12-01')).toBe('Tuesday, 1 December 2026');
    expect(formatDateShort('2026-12-01')).toBe('1 Dec');
    expect(formatDateList('2026-12-01')).toBe('Tue, 1 Dec, 2026');
    expect(formatWeekRange('2026-11-30', '2026-12-05')).toBe('Week of 30 Nov – 5 Dec 2026');
  });
  it('formats log timestamps in IST', () => {
    expect(formatTimestamp('2026-12-01T03:35:07Z')).toBe('1 Dec 2026, 09:05:07 am');
    expect(formatTimestamp(null)).toBe('—');
  });
});
