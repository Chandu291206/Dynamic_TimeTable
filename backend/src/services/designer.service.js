const { classLabel } = require('./timetable.service');

function serializeSlot(slot) {
  return {
    id: slot.id,
    draftId: slot.draftId,
    day: slot.day,
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room || null,
    startPeriodId: slot.startPeriodId || null,
    endPeriodId: slot.endPeriodId || null,
    subjectId: slot.subjectId,
    facultyId: slot.facultyId,
    batchBFacultyId: slot.batchBFacultyId || null,
    subject: slot.subject ? {
      id: slot.subject.id,
      code: slot.subject.code,
      name: slot.subject.name,
      isBreak: slot.subject.isBreak,
    } : null,
    faculty: slot.faculty ? {
      id: slot.faculty.id,
      name: slot.faculty.name,
      staffId: slot.faculty.staffId,
      department: slot.faculty.department,
    } : null,
    batchBFaculty: slot.batchBFaculty ? {
      id: slot.batchBFaculty.id,
      name: slot.batchBFaculty.name,
      staffId: slot.batchBFaculty.staffId,
      department: slot.batchBFaculty.department,
    } : null,
    startPeriod: slot.startPeriod ? {
      id: slot.startPeriod.id,
      order: slot.startPeriod.order,
      name: slot.startPeriod.name,
    } : null,
    endPeriod: slot.endPeriod ? {
      id: slot.endPeriod.id,
      order: slot.endPeriod.order,
      name: slot.endPeriod.name,
    } : null,
  };
}

function serializeDraft(draft) {
  return {
    id: draft.id,
    classId: draft.classId,
    name: draft.name,
    version: draft.version,
    status: draft.status,
    createdById: draft.createdById,
    createdBy: draft.createdBy ? { id: draft.createdBy.id, username: draft.createdBy.username } : null,
    class: draft.class ? {
      id: draft.class.id,
      year: draft.class.year,
      branch: draft.class.branch,
      section: draft.class.section,
      academicYear: draft.class.academicYear,
      label: classLabel(draft.class),
    } : undefined,
    slotsCount: draft.slots ? draft.slots.length : (draft._count?.slots ?? 0),
    slots: draft.slots ? draft.slots.map(serializeSlot) : undefined,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
  };
}

function resolveDesignerPeriods(classRoom, dbPeriods = []) {
  const wh = classRoom?.metadata?.working_hours;
  if (!wh || !Array.isArray(wh.periods) || wh.periods.length === 0) {
    return dbPeriods;
  }

  const list = [];
  for (const p of wh.periods) {
    const [startTime, endTime] = String(p.time || '').split('-').map((s) => s.trim());
    if (!startTime || !endTime) continue;
    list.push({
      id: `meta-p-${p.period}`,
      periodNumber: p.period,
      name: `Period ${p.period}`,
      startTime,
      endTime,
      isBreak: false,
      order: Number(p.period) || list.length + 1,
    });
  }

  if (typeof wh.lunch === 'string' && wh.lunch.includes('-')) {
    const [lunchStart, lunchEnd] = wh.lunch.split('-').map((s) => s.trim());
    if (lunchStart && lunchEnd && !list.some((p) => p.startTime === lunchStart && p.endTime === lunchEnd)) {
      list.push({
        id: 'meta-lunch',
        periodNumber: null,
        name: 'Lunch Break',
        startTime: lunchStart,
        endTime: lunchEnd,
        isBreak: true,
        order: 99,
      });
    }
  }

  if (list.length === 0) return dbPeriods;
  return list.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

module.exports = { serializeSlot, serializeDraft, resolveDesignerPeriods };
