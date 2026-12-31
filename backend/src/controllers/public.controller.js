const { z } = require('zod');
const timetableService = require('../services/timetable.service');
const { parseDate, todayAsIsoDate } = require('../utils/dates');
const { fetchImageBuffer, isAllowedGrietUrl } = require('../utils/imageProxy');
const { latestClasses } = require('../utils/identity');

const idSchema = z.coerce.number().int().positive();

async function getClasses(req, res) {
  const classes = await timetableService.listClasses();
  res.json(classes);
}

async function getTimetable(req, res) {
  const parsedId = idSchema.safeParse(req.params.classId);
  if (!parsedId.success) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Class ID must be a positive integer',
        fields: parsedId.error.flatten().fieldErrors,
      },
    });
  }

  const requestedDate = req.query.date || todayAsIsoDate();
  const date = parseDate(requestedDate);
  if (!date) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date must use YYYY-MM-DD format',
        fields: { date: ['Date must use YYYY-MM-DD format'] },
      },
    });
  }

  const timetable = await timetableService.getTimetable(parsedId.data, date);
  if (!timetable) {
    return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });
  }
  return res.json(timetable);
}

async function getWeeklyTimetable(req, res) {
  const parsedId = idSchema.safeParse(req.params.classId);
  if (!parsedId.success) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Class ID must be a positive integer',
        fields: parsedId.error.flatten().fieldErrors,
      },
    });
  }

  const requestedDate = req.query.date || todayAsIsoDate();
  const date = parseDate(requestedDate);
  if (!date) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date must use YYYY-MM-DD format',
        fields: { date: ['Date must use YYYY-MM-DD format'] },
      },
    });
  }

  const timetable = await timetableService.getWeeklyTimetable(parsedId.data, date);
  if (!timetable) {
    return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });
  }
  return res.json(timetable);
}

async function getTimetableJson(req, res) {
  const parsedId = idSchema.safeParse(req.params.classId);
  if (!parsedId.success) {
    return res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Class ID must be a positive integer' },
    });
  }

  const timetableJsonService = require('../services/timetable-json.service');
  const json = await timetableJsonService.exportTimetableJson(parsedId.data);
  if (!json) {
    return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });
  }
  return res.json(withoutStaffIds(json));
}

function withoutStaffIds(json) {
  const strip = ({ staff_id, batch_b_staff_id, ...rest }) => rest;
  return {
    ...json,
    courses: (json.courses || []).map((course) => ({
      ...strip(course),
      ...(Array.isArray(course.faculty) ? { faculty: course.faculty.map(strip) } : {}),
    })),
  };
}

async function getFacultyImage(req, res) {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Faculty ID must be a positive integer' } });

  const faculty = await timetableService.getFacultyImage(parsedId.data);
  if (!faculty) {
    return res.status(404).json({ success: false, error: { code: 'IMAGE_NOT_FOUND', message: 'Faculty not found' } });
  }

  // Stream upstream image through HTTPS backend to bypass browser mixed-content errors
  if (faculty.imageSourceUrl) {
    try {
      const { buffer, contentType } = await fetchImageBuffer(faculty.imageSourceUrl);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
      return res.type(contentType).send(buffer);
    } catch {
      // Upstream image fetch failed; fallback to stored image data if available
    }
  }

  if (faculty.imageData && faculty.imageMimeType) {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    return res.type(faculty.imageMimeType).send(faculty.imageData);
  }

  return res.status(404).json({ success: false, error: { code: 'IMAGE_NOT_FOUND', message: 'Faculty image not found' } });
}

async function proxyFacultyAvatar(req, res) {
  const rawUrl = req.query.url;
  if (!rawUrl) {
    return res.status(400).json({ success: false, error: { code: 'MISSING_URL', message: 'url query parameter is required' } });
  }

  if (!isAllowedGrietUrl(rawUrl)) {
    return res.status(403).json({ success: false, error: { code: 'FORBIDDEN_DOMAIN', message: 'Only GRIET HTTP/HTTPS domain images can be proxied' } });
  }

  try {
    const { buffer, contentType } = await fetchImageBuffer(rawUrl, { enforceGrietDomain: true });
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    return res.type(contentType).send(buffer);
  } catch (err) {
    return res.status(502).json({ success: false, error: { code: 'PROXY_FAILED', message: err.message } });
  }
}

async function getPeriods(req, res) {
  const prisma = require('../config/database');
  const periods = await prisma.period.findMany({ orderBy: { order: 'asc' } });
  return res.json({ success: true, data: periods });
}

async function searchAvailability(req, res) {
  const prisma = require('../config/database');
  const { buildEffectiveDateSlots } = require('../services/clash.service');
  const { timeToMinutes } = require('../utils/time');
  const { resolveSlotRoom } = require('../utils/room-resolver');

  const dateValue = typeof req.query.date === 'string' ? req.query.date : todayAsIsoDate();
  const date = parseDate(dateValue);
  if (!date) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid date' } });
  }

  const timeStr = typeof req.query.time === 'string' && /^\d{2}:\d{2}$/.test(req.query.time)
    ? req.query.time
    : new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  const targetMin = timeToMinutes(timeStr);
  if (targetMin === null) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid time' } });
  }

  const q = String(req.query.q || '').trim().toLowerCase();
  const jsDay = date.getUTCDay();
  const day = jsDay === 0 ? 6 : jsDay - 1;
  const dayName = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][day];

  const [faculties, withStoredPhoto, allClasses, allSlots, allOverrides] = await Promise.all([
    prisma.faculty.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, designation: true, department: true, imageSourceUrl: true },
    }),
    prisma.faculty.findMany({ where: { isActive: true, imageData: { not: null } }, select: { id: true } }),
    prisma.classRoom.findMany({ orderBy: [{ year: 'asc' }, { branch: 'asc' }, { section: 'asc' }] }),
    day <= 5
      ? prisma.timetableSlot.findMany({
          where: { day },
          include: { class: true, subject: true, faculty: true, batchBFaculty: true },
        })
      : [],
    day <= 5
      ? prisma.timetableOverride.findMany({
          where: { date },
          include: { class: true, subject: true, faculty: true, batchBFaculty: true },
        })
      : [],
  ]);

  const classes = latestClasses(allClasses);
  const currentIds = new Set(classes.map((c) => c.id));
  const recurringSlots = allSlots.filter((s) => currentIds.has(s.classId));
  const dateOverrides = allOverrides.filter((o) => currentIds.has(o.classId));
  const storedPhotoIds = new Set(withStoredPhoto.map((f) => f.id));

  const effectiveSlots = day <= 5
    ? buildEffectiveDateSlots({ recurringSlots, overrides: dateOverrides, day })
    : [];

  const activeNow = effectiveSlots.filter((s) => {
    if (s.subject?.isBreak || s.subject?.code === 'LUNCH') return false;
    const st = timeToMinutes(s.startTime);
    const en = timeToMinutes(s.endTime);
    return st !== null && en !== null && targetMin >= st && targetMin < en;
  });

  const busyFacultyMap = new Map();
  const occupiedRoomMap = new Map();

  for (const s of activeNow) {
    const clsLabel = s.class ? timetableService.classLabel(s.class) : `Class #${s.classId}`;
    const resolvedRoom = resolveSlotRoom(s, s.class?.metadata, dayName);
    if (resolvedRoom) {
      occupiedRoomMap.set(resolvedRoom.trim().toLowerCase(), {
        room: resolvedRoom,
        classLabel: clsLabel,
        subject: s.subject?.name || s.subject?.code || 'Class',
      });
    }
    for (const fid of [s.facultyId, s.batchBFacultyId].filter(Boolean)) {
      busyFacultyMap.set(fid, {
        classLabel: clsLabel,
        subject: s.subject?.name || s.subject?.code || 'Class',
        room: resolvedRoom || null,
        startTime: s.startTime,
        endTime: s.endTime,
      });
    }
  }

  const allRooms = new Set();
  for (const cls of classes) {
    const meta = cls.metadata?.classroom;
    if (typeof meta?.theory === 'string' && meta.theory.trim()) allRooms.add(meta.theory.trim());
    if (meta?.theory && typeof meta.theory === 'object') {
      Object.values(meta.theory).forEach((r) => { if (r) allRooms.add(String(r).trim()); });
    }
    if (meta?.labs && typeof meta.labs === 'object') {
      Object.values(meta.labs).forEach((r) => { if (r) allRooms.add(String(r).trim()); });
    }
  }
  for (const s of recurringSlots) {
    if (s.room && s.room.trim()) allRooms.add(s.room.trim());
  }

  // Public faculty list omits email and staffId (Decision D5)
  const facultyResults = faculties
    .filter((f) => !q || f.name.toLowerCase().includes(q) || (f.department || '').toLowerCase().includes(q))
    .map((f) => {
      const busy = busyFacultyMap.get(f.id) || null;
      return {
        id: f.id,
        name: f.name,
        designation: f.designation,
        department: f.department,
        imageUrl: f.imageSourceUrl || (storedPhotoIds.has(f.id) ? `/api/faculty/${f.id}/image` : null),
        status: busy ? 'BUSY' : 'FREE',
        currentSession: busy,
      };
    });

  const roomResults = Array.from(allRooms)
    .sort()
    .filter((r) => !q || r.toLowerCase().includes(q))
    .map((roomName) => {
      const occ = occupiedRoomMap.get(roomName.toLowerCase()) ||
        occupiedRoomMap.get(`room ${roomName.toLowerCase()}`) ||
        occupiedRoomMap.get(`lab ${roomName.toLowerCase()}`) ||
        null;
      return {
        room: roomName,
        status: occ ? 'OCCUPIED' : 'FREE',
        occupiedBy: occ,
      };
    });

  return res.json({
    success: true,
    data: {
      date: dateValue,
      time: timeStr,
      dayName,
      faculty: facultyResults,
      rooms: roomResults,
    },
  });
}

async function getTimetableIcs(req, res) {
  const { generateIcsCalendar } = require('../utils/ics');
  const parsedId = idSchema.safeParse(req.params.classId);
  if (!parsedId.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Class ID must be a positive integer' } });
  }

  const dateValue = typeof req.query.date === 'string' ? req.query.date : todayAsIsoDate();
  const date = parseDate(dateValue);
  if (!date) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid date' } });
  }

  // Four weeks from the requested date, so date-specific overrides are included
  const weeks = [];
  for (let offset = 0; offset < 4; offset++) {
    const ref = new Date(date);
    ref.setUTCDate(ref.getUTCDate() + offset * 7);
    const week = await timetableService.getWeeklyTimetable(parsedId.data, ref);
    if (!week) {
      return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });
    }
    weeks.push(week);
  }
  const weekly = weeks[0];

  const events = [];
  for (const d of weeks.flatMap((w) => w.days || [])) {
    for (const slot of d.slots || []) {
      if (slot.subject?.isBreak || slot.subject?.code === 'LUNCH') continue;
      events.push({
        uid: `class-${parsedId.data}-${d.date}-${slot.startTime}@griet-timetable`,
        date: d.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        summary: slot.subject?.name || slot.subject?.code || 'Class',
        location: slot.room || 'TBA',
        description: [
          weekly.class?.label,
          slot.faculty?.name ? `Faculty: ${slot.faculty.name}` : null,
          slot.isOverride ? 'Schedule Override' : null,
        ].filter(Boolean).join(' · '),
      });
    }
  }

  const icsText = generateIcsCalendar({
    title: `${weekly.class?.label || 'Class'} Timetable`,
    events,
  });

  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="timetable-${parsedId.data}.ics"`);
  return res.send(icsText);
}

module.exports = {
  getClasses,
  getPeriods,
  searchAvailability,
  getTimetable,
  getWeeklyTimetable,
  getTimetableIcs,
  getTimetableJson,
  getFacultyImage,
  proxyFacultyAvatar,
};
