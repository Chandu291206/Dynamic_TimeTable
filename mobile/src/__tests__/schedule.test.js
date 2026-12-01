import { nowNextFromSessions, reminderSchedule, sessionsFromFaculty, sessionsFromWeekly } from '../utils/schedule';

const weekly = {
  days: [
    {
      date: '2026-12-01',
      slots: [
        { startTime: '09:00', endTime: '10:40', subject: { code: 'CN' }, faculty: { name: 'Dr. G. Prasanthi' }, room: '1302' },
        { startTime: '12:20', endTime: '12:55', subject: { code: 'LUNCH', isBreak: true } },
        { startTime: '12:55', endTime: '13:45', subject: { code: 'ML' }, faculty: null, room: 'Room 2201', isOverride: true },
      ],
    },
    { date: '2026-12-02', slots: [{ startTime: '09:00', endTime: '09:50', subject: { code: 'AI' }, faculty: { name: 'X' } }] },
  ],
};

describe('sessions + widget now/next', () => {
  const sessions = sessionsFromWeekly(weekly);
  it('flattens weekly data with rooms and faculty', () => {
    expect(sessions).toHaveLength(4);
    expect(sessions[0]).toMatchObject({ date: '2026-12-01', title: 'CN', subtitle: 'Dr. G. Prasanthi', room: 'Room 1302' });
    expect(sessions[2]).toMatchObject({ title: 'ML', subtitle: 'TBA', isOverride: true });
  });
  it('current + next within the day (IST)', () => {
    const { current, next } = nowNextFromSessions(sessions, new Date('2026-12-01T04:30:00Z')); // 10:00 IST
    expect(current.title).toBe('CN');
    expect(next.title).toBe('ML');
  });
  it('next rolls over to a later day', () => {
    const { current, next } = nowNextFromSessions(sessions, new Date('2026-12-01T10:30:00Z')); // 16:00 IST
    expect(current).toBeNull();
    expect(next).toMatchObject({ date: '2026-12-02', title: 'AI' });
  });
});

describe('reminders', () => {
  it('fires 5 minutes before each future teaching session, skipping breaks and past ones', () => {
    const plan = reminderSchedule(sessionsFromWeekly(weekly), new Date('2026-12-01T04:30:00Z'));
    expect(plan.map((r) => r.fireAt.toISOString())).toEqual(['2026-12-01T07:20:00.000Z', '2026-12-02T03:25:00.000Z']);
    expect(plan[0].title).toBe('ML in 5 minutes');
    expect(plan[0].body).toContain('12:55 – 13:45');
  });
});

describe('faculty sessions', () => {
  it('expands recurring slots onto upcoming dates (no Sundays)', () => {
    const data = { slots: [{ day: 0, startTime: '09:00', endTime: '09:50', subject: { code: 'COI' }, class: { year: 2, branch: 'CSE', section: 'I' }, batch: 'All', room: '1302' }] };
    const s = sessionsFromFaculty(data, '2026-11-30', 8);
    expect(s.map((x) => x.date)).toEqual(['2026-11-30', '2026-12-07']);
    expect(s[0].subtitle).toBe('Y2 · CSE · Sec I');
  });
});
