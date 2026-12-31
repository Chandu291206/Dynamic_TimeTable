const prisma = require('../config/database');

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function dayNumberToName(dayNum) {
  if (dayNum === null || dayNum === undefined) return null;
  if (typeof dayNum === 'string') return dayNum;
  return DAY_NAMES[dayNum] || `Day ${dayNum}`;
}

async function recordLog({
  action,
  performedBy,
  year = null,
  branch = null,
  section = null,
  day = null,
  date = null,
  details = null,
}) {
  try {
    const dayStr = typeof day === 'number' ? dayNumberToName(day) : (day || null);
    await prisma.timetableLog.create({
      data: {
        action: action || 'TIMETABLE_UPDATE',
        performedBy: performedBy || 'Administrator',
        year: year ? parseInt(year, 10) : null,
        branch: branch ? String(branch) : null,
        section: section ? String(section) : null,
        day: dayStr,
        date: date ? String(date) : null,
        details: details || null,
      },
    });
  } catch (err) {
    console.error('Failed to record timetable log:', err.message);
  }
}

async function getLogs({ limit = 150, offset = 0 } = {}) {
  try {
    return await prisma.timetableLog.findMany({
      orderBy: { timestamp: 'desc' },
      take: limit,
      skip: offset,
    });
  } catch (err) {
    console.error('Failed to fetch timetable logs:', err.message);
    return [];
  }
}

module.exports = {
  recordLog,
  getLogs,
  dayNumberToName,
};
