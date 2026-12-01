/**
 * Pure helpers that turn timetable API payloads into a flat list of dated sessions, used by local
 * reminders and the home-screen widget. All dates/times are IST wall-clock values.
 *
 * Session: { date:'YYYY-MM-DD', startTime, endTime, title, subtitle, room, isBreak, isOverride }
 */
import { istDateTimeToDate, istMinutesNow, shiftIsoDate, timetableDayOfIso, todayIsoIST } from './ist.js';
import { isLunchSlot, toMinutes } from './timetable.js';

function roomText(room) {
  if (!room) return '';
  return String(room).startsWith('Room') ? String(room) : `Room ${room}`;
}

/** Saved class: sessions from one or more weekly payloads (already override-merged by the server). */
export function sessionsFromWeekly(...weeklies) {
  const out = [];
  const seen = new Set();
  for (const weekly of weeklies) {
    for (const day of weekly?.days || []) {
      for (const slot of day.slots || []) {
        const key = `${day.date}|${slot.startTime}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const isBreak = isLunchSlot(slot);
        out.push({
          date: day.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          title: isBreak ? 'Lunch Break' : slot.subject?.code || slot.subject?.name || 'Class',
          subtitle: isBreak ? '' : slot.faculty?.name || 'TBA',
          room: isBreak ? '' : roomText(slot.room),
          isBreak,
          isOverride: Boolean(slot.isOverride),
        });
      }
    }
  }
  return sortSessions(out);
}

/** Faculty: recurring slots expanded onto the next `days` calendar dates (IST). */
export function sessionsFromFaculty(data, fromIso = todayIsoIST(), days = 8) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const date = shiftIsoDate(fromIso, i);
    const day = timetableDayOfIso(date);
    if (day > 5) continue;
    for (const slot of (data?.slots || []).filter((s) => s.day === day)) {
      const cls = slot.class ? `Y${slot.class.year} · ${slot.class.branch} · Sec ${slot.class.section}` : 'Unassigned Class';
      out.push({
        date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        title: slot.subject?.code || slot.subject?.name || 'Class',
        subtitle: slot.batch && slot.batch !== 'All' ? `${cls} (${slot.batch})` : cls,
        room: roomText(slot.room),
        isBreak: Boolean(slot.subject?.isBreak),
        isOverride: false,
      });
    }
  }
  return sortSessions(out);
}

export function sortSessions(list) {
  return [...list].sort((a, b) => (a.date === b.date ? toMinutes(a.startTime) - toMinutes(b.startTime) : a.date.localeCompare(b.date)));
}

/**
 * Current session (today, in progress) and the next teaching session (may be on a later day).
 */
export function nowNextFromSessions(sessions, now = new Date()) {
  const today = todayIsoIST(now);
  const minutes = istMinutesNow(now);
  const current =
    sessions.find((s) => s.date === today && toMinutes(s.startTime) <= minutes && minutes < toMinutes(s.endTime)) || null;
  const next =
    sessions.find(
      (s) => !s.isBreak && (s.date > today || (s.date === today && toMinutes(s.startTime) > minutes))
    ) || null;
  return { current, next, today };
}

/** Local reminders: `leadMinutes` before each future teaching session (max `limit`). */
export function reminderSchedule(sessions, now = new Date(), { leadMinutes = 5, limit = 60 } = {}) {
  const out = [];
  for (const s of sessions) {
    if (s.isBreak) continue;
    const start = istDateTimeToDate(s.date, s.startTime);
    const fireAt = new Date(start.getTime() - leadMinutes * 60000);
    if (fireAt.getTime() <= now.getTime() + 5000) continue;
    out.push({
      fireAt,
      title: `${s.title} in ${leadMinutes} minutes`,
      body: [`${s.startTime} – ${s.endTime}`, s.room, s.subtitle].filter(Boolean).join(' · '),
      session: s,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** "Today" / "Tomorrow" / weekday label for a session date relative to today (widget). */
export function relativeDayLabel(date, today) {
  if (date === today) return 'Today';
  if (date === shiftIsoDate(today, 1)) return 'Tomorrow';
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const [y, m, d] = date.split('-').map(Number);
  return names[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
