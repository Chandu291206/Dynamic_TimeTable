const prisma = require('../config/database');
const { extractElectiveTag } = require('./timetable.service');
const logger = require('../utils/logger');

function normalizeNameForMatch(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b(dr|mr|mrs|ms|prof|professor)\.?\s*/gi, '')
    .replace(/[^a-z0-9]/g, '');
}

function normalizeStaffIdForMatch(staffId) {
  return String(staffId || '').trim().toUpperCase();
}

function stripParens(str) {
  return String(str || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

function buildCourseKeys(course) {
  const keys = new Set();
  const add = (val) => {
    const clean = String(val || '').trim().toUpperCase();
    if (clean) keys.add(clean);
  };

  add(course.shortform);
  add(stripParens(course.shortform));
  add(course.course_name);
  add(stripParens(course.course_name));
  add(course.course_code);

  const tag =
    extractElectiveTag(course.shortform) ||
    extractElectiveTag(course.course_name) ||
    extractElectiveTag(course.course_code);
  if (tag) {
    add(tag);
  }

  return keys;
}

function slotMatchesCourse(slot, courseKeys) {
  const candidates = [
    slot.subject?.code,
    stripParens(slot.subject?.code),
    slot.subject?.name,
    stripParens(slot.subject?.name),
    extractElectiveTag(slot.subject?.code),
    extractElectiveTag(slot.subject?.name),
  ];

  for (const c of candidates) {
    const clean = String(c || '').trim().toUpperCase();
    if (clean && courseKeys.has(clean)) {
      return true;
    }
  }
  return false;
}

function extractCourseFacultyRefs(course) {
  const refs = [];
  if (!course || !course.faculty) return refs;

  if (typeof course.faculty === 'string') {
    const name = course.faculty.trim();
    if (name) refs.push({ name, staffId: course.staff_id || null });
  } else if (Array.isArray(course.faculty)) {
    for (const item of course.faculty) {
      if (typeof item === 'string' && item.trim()) {
        refs.push({ name: item.trim(), staffId: null });
      } else if (item && typeof item === 'object' && (item.name || item.staff_id || item.staffId)) {
        refs.push({
          name: (item.name || '').trim() || null,
          staffId: (item.staff_id || item.staffId || '').trim() || null,
        });
      }
    }
  }
  return refs;
}

function matchFacultyFromRef(ref, facultyByStaffId, facultyByName) {
  if (!ref) return null;
  if (ref.staffId) {
    const byId = facultyByStaffId.get(normalizeStaffIdForMatch(ref.staffId));
    if (byId) return byId;
  }
  if (ref.name) {
    const byName = facultyByName.get(normalizeNameForMatch(ref.name));
    if (byName) return byName;
  }
  return null;
}

/**
 * Reconciles TimetableSlot.facultyId and batchBFacultyId against ClassRoom.metadata.courses.
 * Can be scoped to specific faculty records (e.g. after create/update) or run across all faculty.
 */
async function reconcileSlotsForFaculty(targetFaculty = null, { db = prisma, dryRun = false } = {}) {
  const targetList = targetFaculty
    ? (Array.isArray(targetFaculty) ? targetFaculty : [targetFaculty]).filter(Boolean)
    : await db.faculty.findMany({ where: { isActive: true } });

  if (targetList.length === 0) {
    return { inspectedSlots: 0, updatedSlots: 0, updates: [] };
  }

  const facultyByStaffId = new Map();
  const facultyByName = new Map();
  for (const f of targetList) {
    if (f.staffId) facultyByStaffId.set(normalizeStaffIdForMatch(f.staffId), f);
    if (f.name) facultyByName.set(normalizeNameForMatch(f.name), f);
  }

  const classes = await db.classRoom.findMany({
    include: {
      slots: {
        include: { subject: true },
      },
    },
  });

  let inspectedSlots = 0;
  let updatedSlots = 0;
  const updates = [];

  for (const cls of classes) {
    const courses = cls.metadata?.courses;
    if (!Array.isArray(courses) || courses.length === 0) continue;

    // Pre-match courses in this class that reference any target faculty
    const matchedCourseEntries = [];
    for (const course of courses) {
      const refs = extractCourseFacultyRefs(course);
      if (refs.length === 0) continue;

      const primary = matchFacultyFromRef(refs[0], facultyByStaffId, facultyByName);
      const secondary = refs[1] ? matchFacultyFromRef(refs[1], facultyByStaffId, facultyByName) : null;

      if (primary || secondary) {
        matchedCourseEntries.push({
          course,
          keys: buildCourseKeys(course),
          primaryId: primary?.id || null,
          secondaryId: secondary?.id || null,
        });
      }
    }

    if (matchedCourseEntries.length === 0) continue;

    for (const slot of cls.slots) {
      if (!slot.subject || slot.subject.isBreak || slot.subject.code === 'LUNCH') continue;
      inspectedSlots += 1;

      const entry = matchedCourseEntries.find((e) => slotMatchesCourse(slot, e.keys));
      if (!entry) continue;

      const updateData = {};
      if (entry.primaryId && !slot.facultyId) {
        updateData.facultyId = entry.primaryId;
      }
      if (entry.secondaryId && !slot.batchBFacultyId) {
        updateData.batchBFacultyId = entry.secondaryId;
      }

      if (Object.keys(updateData).length > 0) {
        if (!dryRun) {
          await db.timetableSlot.update({
            where: { id: slot.id },
            data: updateData,
          });
        }
        updatedSlots += 1;
        updates.push({
          slotId: slot.id,
          classLabel: `Y${cls.year}-${cls.branch}-${cls.section}`,
          day: slot.day,
          startTime: slot.startTime,
          subject: slot.subject.code,
          ...updateData,
        });
      }
    }
  }

  if (updatedSlots > 0 && !dryRun) {
    logger.info('Reconciled timetable slots for faculty records', { updatedSlots, inspectedSlots });
  }

  return { inspectedSlots, updatedSlots, updates };
}

module.exports = {
  reconcileSlotsForFaculty,
  normalizeNameForMatch,
  normalizeStaffIdForMatch,
};
