import { buildDayRow, buildEffectivePeriods, buildFacultyDayRow, computeNowNext, facultyPeriods, facultySlotLookup, isLunchSlot, isSlotCurrent, validateOverrideForm } from '../utils/timetable';

const cn = { id: 1, startTime: '09:00', endTime: '10:40', subject: { code: 'CN', name: 'Computer Networks' } };
const ai = { id: 2, startTime: '10:40', endTime: '11:30', subject: { code: 'AI' } };
const lunch = { id: 3, startTime: '12:20', endTime: '12:55', subject: { code: 'LUNCH', name: 'LUNCH', isBreak: true } };
const ovr = { id: 4, startTime: '12:55', endTime: '13:45', subject: { code: 'ML' }, isOverride: true };

describe('current period (IST minutes)', () => {
  it('is half-open [start, end)', () => {
    expect(isSlotCurrent(cn, 9 * 60)).toBe(true);
    expect(isSlotCurrent(cn, 10 * 60 + 39)).toBe(true);
    expect(isSlotCurrent(cn, 10 * 60 + 40)).toBe(false);
  });
  it('now/next skips breaks for "next"', () => {
    const { current, next } = computeNowNext([lunch, ai, cn, ovr], 11 * 60 + 45);
    expect(current).toBeNull();
    expect(next).toBe(ovr);
    expect(computeNowNext([lunch, ovr], 12 * 60 + 30).current).toBe(lunch);
  });
});

describe('weekly matrix', () => {
  it('inserts lunch when missing and sorts periods', () => {
    const periods = buildEffectivePeriods({
      periods: [
        { startTime: '09:50', endTime: '10:40', period: 2 },
        { startTime: '09:00', endTime: '09:50', period: 1 },
      ],
    });
    expect(periods.map((p) => p.startTime)).toEqual(['09:00', '09:50', '12:20']);
    expect(periods[2].isLunch).toBe(true);
  });

  it('merges multi-period labs into one cell and keeps lunch as its own column', () => {
    const periods = buildEffectivePeriods({});
    const row = buildDayRow([cn, ai, lunch, ovr], periods);
    const types = row.map((c) => [c.type, c.span]);
    expect(types).toEqual([
      ['slot', 2], // CN 09:00–10:40 spans P1+P2
      ['slot', 1], // AI
      ['empty', 1],
      ['lunch', 1],
      ['slot', 1], // override ML
      ['empty', 1],
      ['empty', 1],
    ]);
    expect(row[0].slot).toBe(cn);
  });

  it('carries the server override flag through to the cell (override merging happens server-side)', () => {
    const row = buildDayRow([ovr], buildEffectivePeriods({}));
    const cell = row.find((c) => c.type === 'slot');
    expect(cell.slot.isOverride).toBe(true);
  });

  it('detects lunch/break slots like TimetableCell', () => {
    expect(isLunchSlot(lunch)).toBe(true);
    expect(isLunchSlot({ subject: { name: ' lunch ' } })).toBe(true);
    expect(isLunchSlot(ai)).toBe(false);
  });
});

describe('faculty schedule', () => {
  const data = {
    periods: [
      { startTime: '09:00', endTime: '09:50', period: 1 },
      { startTime: '09:50', endTime: '10:40', period: 2 },
      { startTime: '10:40', endTime: '11:30', period: 3 },
    ],
    slots: [{ id: 9, day: 1, startTime: '09:00', endTime: '10:40', batch: 'Batch A' }],
  };
  it('merges consecutive periods covered by the same slot', () => {
    const periods = facultyPeriods(data);
    const row = buildFacultyDayRow(1, periods, facultySlotLookup(data, periods));
    expect(row.map((c) => c.span)).toEqual([2, 1]);
    expect(row[0].slots[0].id).toBe(9);
  });
});

describe('CR override form validation (same messages as the web)', () => {
  it('requires a date and rejects Sundays', () => {
    expect(validateOverrideForm({ date: '', startTime: '09:00', endTime: '09:50' }).date).toBe('Date is required.');
    expect(validateOverrideForm({ date: '2026-12-06', startTime: '09:00', endTime: '09:50' }).date).toBe('Sundays have no teaching slots to override.');
  });
  it('requires end after start', () => {
    expect(validateOverrideForm({ date: '2026-12-01', startTime: '10:00', endTime: '09:00' }).endTime).toBe('End time must be later than start time.');
    expect(validateOverrideForm({ date: '2026-12-01', startTime: '', endTime: '' })).toEqual({ startTime: 'Start time is required.', endTime: 'End time is required.' });
    expect(validateOverrideForm({ date: '2026-12-01', startTime: '09:00', endTime: '09:50' })).toEqual({});
  });
});
