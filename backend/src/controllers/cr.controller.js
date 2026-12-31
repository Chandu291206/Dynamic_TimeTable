const { z } = require('zod');
const prisma = require('../config/database');
const { classLabel, getTimetable } = require('../services/timetable.service');
const { parseDate, todayAsIsoDate } = require('../utils/dates');
const { timeToMinutes, timesOverlap } = require('../utils/time');
const { createOverrideSchema } = require('../validators/override.schema');
const { recordLog } = require('../services/timetable-log.service');
const {
  acquireClashLock,
  assertNoClashes,
  buildEffectiveDateSlots,
  sameAcademicYearWhere,
} = require('../services/clash.service');
const logger = require('../utils/logger');

const daysSchema = z.coerce.number().int().min(1).max(31).default(7);

function formatOverride(override) {
  return {
    id: override.id,
    date: override.date.toISOString().slice(0, 10),
    startTime: override.startTime,
    endTime: override.endTime,
    room: override.room || null,
    subjectId: override.subjectId,
    facultyId: override.facultyId,
    batchBFacultyId: override.batchBFacultyId || null,
    subject: override.subject ? { id: override.subject.id, code: override.subject.code, name: override.subject.name, isBreak: override.subject.isBreak } : null,
    faculty: override.faculty ? { id: override.faculty.id, name: override.faculty.name, staffId: override.faculty.staffId, department: override.faculty.department } : null,
    batchBFaculty: override.batchBFaculty ? { id: override.batchBFaculty.id, name: override.batchBFaculty.name, staffId: override.batchBFaculty.staffId, department: override.batchBFaculty.department } : null,
    createdAt: override.createdAt,
  };
}

async function dashboard(req, res) {
  const classRoom = await prisma.classRoom.findUnique({ where: { id: req.user.classId } });
  if (!classRoom) {
    return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Your assigned class is unavailable' } });
  }

  const todayValue = todayAsIsoDate();
  const today = parseDate(todayValue);
  const endDate = new Date(today);
  endDate.setUTCDate(endDate.getUTCDate() + 7);
  const [timetable, overrides, subjects, faculty] = await Promise.all([
    getTimetable(classRoom.id, today),
    prisma.timetableOverride.findMany({
      where: { classId: classRoom.id, date: { gte: today, lte: endDate } },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      include: { subject: true, faculty: true, batchBFaculty: true },
    }),
    prisma.subject.findMany({ orderBy: { name: 'asc' }, select: { id: true, code: true, name: true, isBreak: true } }),
    prisma.faculty.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, staffId: true, department: true } }),
  ]);

  return res.json({
    success: true,
    data: {
      user: req.user,
      class: { id: classRoom.id, label: classLabel(classRoom) },
      timetable,
      upcomingOverrides: overrides.map(formatOverride),
      subjects,
      faculty,
    },
  });
}

async function upcomingOverrides(req, res) {
  const parsedDays = daysSchema.safeParse(req.query.days);
  if (!parsedDays.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'days must be an integer between 1 and 31' } });
  }

  const today = parseDate(todayAsIsoDate());
  const endDate = new Date(today);
  endDate.setUTCDate(endDate.getUTCDate() + parsedDays.data);
  const overrides = await prisma.timetableOverride.findMany({
    where: { classId: req.user.classId, date: { gte: today, lte: endDate } },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    include: { subject: true, faculty: true, batchBFaculty: true },
  });
  return res.json({ success: true, data: overrides.map(formatOverride) });
}

async function createOverride(req, res) {
  const parsed = createOverrideSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid override data', fields: parsed.error.flatten().fieldErrors } });
  }

  const { date: dateValue, startTime, endTime, room = null, subjectId = null, facultyId = null, batchBFacultyId = null } = parsed.data;
  const date = parseDate(dateValue);
  if (!date) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Date must be valid' } });
  }
  if (timeToMinutes(startTime) >= timeToMinutes(endTime)) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Start time must be before end time', fields: { endTime: 'End time must be after start time' } } });
  }

  const day = date.getUTCDay() === 0 ? 6 : date.getUTCDay() - 1;
  if (day > 5) {
    return res.status(400).json({ success: false, error: { code: 'INVALID_OVERRIDE', message: 'Overrides require a scheduled Monday–Saturday timetable day' } });
  }

  try {
    const override = await prisma.$transaction(async (tx) => {
      await acquireClashLock(tx);

      const [classRoom, subject, faculty, batchBFaculty, recurringSlots, existingOverrides] = await Promise.all([
        tx.classRoom.findUnique({ where: { id: req.user.classId } }),
        subjectId ? tx.subject.findUnique({ where: { id: subjectId } }) : null,
        facultyId ? tx.faculty.findUnique({ where: { id: facultyId } }) : null,
        batchBFacultyId ? tx.faculty.findUnique({ where: { id: batchBFacultyId } }) : null,
        tx.timetableSlot.findMany({ where: { classId: req.user.classId, day }, select: { startTime: true, endTime: true } }),
        tx.timetableOverride.findMany({ where: { classId: req.user.classId, date }, select: { startTime: true, endTime: true } }),
      ]);

      if (!classRoom) {
        const err = new Error('Your assigned class is unavailable');
        err.status = 403;
        err.code = 'FORBIDDEN';
        throw err;
      }
      if (subjectId && !subject) {
        const err = new Error('Subject not found');
        err.status = 400;
        err.code = 'VALIDATION_ERROR';
        err.fields = { subjectId: 'Choose an existing subject' };
        throw err;
      }
      if (facultyId && !faculty) {
        const err = new Error('Faculty member not found');
        err.status = 400;
        err.code = 'VALIDATION_ERROR';
        err.fields = { facultyId: 'Choose an existing faculty member' };
        throw err;
      }
      if (batchBFacultyId && !batchBFaculty) {
        const err = new Error('Batch B Faculty member not found');
        err.status = 400;
        err.code = 'VALIDATION_ERROR';
        err.fields = { batchBFacultyId: 'Choose an existing faculty member' };
        throw err;
      }

      const proposed = { startTime, endTime };
      if (!recurringSlots.some((slot) => timesOverlap(proposed, slot))) {
        const err = new Error('Override must overlap an existing timetable slot');
        err.status = 400;
        err.code = 'INVALID_OVERRIDE';
        throw err;
      }
      if (existingOverrides.some((ov) => timesOverlap(proposed, ov))) {
        const err = new Error('This override conflicts with an existing override for the class and date');
        err.status = 409;
        err.code = 'OVERRIDE_CONFLICT';
        throw err;
      }

      if (subject && subject.isBreak && (facultyId || batchBFacultyId)) {
        const err = new Error('Break sessions cannot have faculty assigned');
        err.status = 400;
        err.code = 'BREAK_HAS_FACULTY';
        throw err;
      }

      const facultyIds = [facultyId, batchBFacultyId].filter(Boolean);
      let effectiveOtherSlots = [];
      if (facultyIds.length > 0) {
        const yearFilter = sameAcademicYearWhere(classRoom.academicYear);
        const [otherRecurringSlots, otherDateOverrides] = await Promise.all([
          tx.timetableSlot.findMany({
            where: { classId: { not: req.user.classId }, day, ...yearFilter },
            include: { class: true, subject: true, faculty: true, batchBFaculty: true },
          }),
          tx.timetableOverride.findMany({
            where: { classId: { not: req.user.classId }, date, ...yearFilter },
            include: { class: true, subject: true, faculty: true, batchBFaculty: true },
          }),
        ]);
        effectiveOtherSlots = buildEffectiveDateSlots({
          recurringSlots: otherRecurringSlots,
          overrides: otherDateOverrides,
          day,
        });
      }

      const faculties = {};
      if (faculty) faculties[faculty.id] = faculty;
      if (batchBFaculty) faculties[batchBFaculty.id] = batchBFaculty;

      assertNoClashes({
        candidateSlots: [{
          classId: req.user.classId,
          day,
          startTime,
          endTime,
          subjectId,
          facultyId,
          batchBFacultyId,
        }],
        existingSlots: effectiveOtherSlots,
        references: {
          classes: { [classRoom.id]: classRoom },
          subjects: subject ? { [subject.id]: subject } : {},
          faculties,
        },
      });

      return tx.timetableOverride.create({
        data: { classId: req.user.classId, date, startTime, endTime, room, subjectId, facultyId, batchBFacultyId },
        include: { subject: true, faculty: true, batchBFaculty: true, class: true },
      });
    });

    logger.audit('OVERRIDE_CREATED', { overrideId: override.id, classId: override.classId, date: dateValue, startTime, endTime, crUserId: req.user.id });
    await recordLog({
      action: 'TIMETABLE_OVERWRITE',
      performedBy: req.user?.username || 'CR',
      year: override.class?.year,
      branch: override.class?.branch,
      section: override.class?.section,
      day,
      date: dateValue,
      details: `Overrode slot ${startTime}–${endTime} with ${override.subject?.name || 'Self study'} (${override.faculty?.name || 'TBA'})`,
    });
    return res.status(201).json({ success: true, data: formatOverride(override) });
  } catch (err) {
    if (err.name === 'ClashError' || err.code === 'CLASH_DETECTED') {
      return res.status(409).json({
        success: false,
        error: { code: 'CLASH_DETECTED', message: err.message, clashes: err.clashes || [] },
      });
    }
    if (err.status) {
      return res.status(err.status).json({
        success: false,
        error: { code: err.code || 'VALIDATION_ERROR', message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
      });
    }
    throw err;
  }
}

async function deleteOverride(req, res) {
  const parsedId = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!parsedId.success) {
    return res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Override ID must be a positive integer', fields: parsedId.error.flatten().fieldErrors },
    });
  }

  const override = await prisma.timetableOverride.findUnique({
    where: { id: parsedId.data },
    include: { class: true, subject: true, faculty: true },
  });
  if (!override) {
    return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Override not found' } });
  }

  if (override.classId !== req.user.classId) {
    return res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'You do not have permission to delete overrides for another class' },
    });
  }

  await prisma.timetableOverride.delete({ where: { id: parsedId.data } });
  logger.audit('OVERRIDE_DELETED', { overrideId: override.id, classId: override.classId, crUserId: req.user.id });
  await recordLog({
    action: 'OVERRIDE_DELETED',
    performedBy: req.user?.username || 'CR',
    year: override.class?.year,
    branch: override.class?.branch,
    section: override.class?.section,
    day: null,
    date: override.date ? override.date.toISOString().slice(0, 10) : null,
    details: `Removed override ${override.startTime}–${override.endTime} (${override.subject?.name || 'Slot'})`,
  });
  return res.status(204).send();
}

module.exports = { dashboard, upcomingOverrides, createOverride, deleteOverride };
