const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { importTimetableJson, importWithin, previewImportTimetableJson } = require('../src/services/timetable-json.service');
const { generateIcsCalendar } = require('../src/utils/ics');
const {
  ClashError,
  sameAcademicYearWhere,
  detectExistingClashes,
  validateSlotNoClash,
  getFacultyBusyMap,
} = require('../src/services/clash.service');

const cseJsonPath = path.join(__dirname, '../src/data/cse1-timetable.json');
const sampleCseJson = JSON.parse(fs.readFileSync(cseJsonPath, 'utf8'));

/**
 * Minimal in-memory fake Prisma db supporting the queries used by
 * importTimetableJson / importWithin and clash.service helpers.
 */
function createFakeDb({ initialSlots = [], initialClasses = [], initialFaculties = [] } = {}) {
  let nextClassId = 100;
  let nextFacultyId = 200;
  let nextSubjectId = 300;
  let nextSlotId = 400;

  const classes = [...initialClasses];
  const faculties = [...initialFaculties];
  const subjects = [];
  const periods = [
    { id: 1, order: 1, startTime: '09:00', endTime: '09:50', isBreak: false },
    { id: 2, order: 2, startTime: '09:50', endTime: '10:40', isBreak: false },
    { id: 3, order: 3, startTime: '10:40', endTime: '11:30', isBreak: false },
    { id: 4, order: 4, startTime: '11:30', endTime: '12:20', isBreak: false },
    { id: 5, order: 5, startTime: '12:55', endTime: '13:45', isBreak: false },
    { id: 6, order: 6, startTime: '13:45', endTime: '14:35', isBreak: false },
    { id: 7, order: 7, startTime: '14:35', endTime: '15:25', isBreak: false },
  ];
  let slots = [...initialSlots];
  const calls = [];

  function matchesAcademicYear(slot, where) {
    if (!where?.class?.academicYear) return true;
    const cls = slot.class || classes.find((c) => c.id === slot.classId);
    const wanted = where.class.academicYear;
    return wanted.in ? wanted.in.includes(cls?.academicYear) : cls?.academicYear === wanted;
  }

  const db = {
    calls,
    get slots() {
      return slots;
    },
    get classes() {
      return classes;
    },
    $executeRaw: async () => {
      calls.push('$executeRaw');
      return 1;
    },
    $transaction: async (fn) => {
      calls.push('$transaction');
      // Snapshot state for rollback simulation
      const classesSnap = classes.map((c) => ({ ...c }));
      const facultiesSnap = faculties.map((f) => ({ ...f }));
      const subjectsSnap = subjects.map((s) => ({ ...s }));
      const slotsSnap = slots.map((s) => ({ ...s }));
      try {
        return await fn(db);
      } catch (err) {
        classes.length = 0;
        classes.push(...classesSnap);
        faculties.length = 0;
        faculties.push(...facultiesSnap);
        subjects.length = 0;
        subjects.push(...subjectsSnap);
        slots = slotsSnap;
        throw err;
      }
    },
    classRoom: {
      findUnique: async ({ where }) => {
        const key = where.year_branch_section_academicYear;
        if (!key) return classes.find((c) => c.id === where.id) || null;
        return classes.find((c) => Object.entries(key).every(([k, v]) => c[k] === v)) || null;
      },
      upsert: async ({ where, update, create }) => {
        const key = where.year_branch_section_academicYear;
        let existing = classes.find(
          (c) =>
            c.year === key.year &&
            c.branch === key.branch &&
            c.section === key.section &&
            c.academicYear === key.academicYear,
        );
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        existing = { id: ++nextClassId, ...create };
        classes.push(existing);
        return existing;
      },
    },
    faculty: {
      findUnique: async ({ where }) => {
        if (where.id !== undefined) return faculties.find((f) => f.id === where.id) || null;
        return faculties.find((f) => f.staffId === where.staffId) || null;
      },
      create: async ({ data }) => {
        const fac = { id: ++nextFacultyId, isActive: true, ...data };
        faculties.push(fac);
        return fac;
      },
    },
    subject: {
      findFirst: async ({ where }) => subjects.find((s) => s.isBreak === where.isBreak) || null,
      findUnique: async ({ where }) => {
        if (where.id !== undefined) return subjects.find((s) => s.id === where.id) || null;
        return subjects.find((s) => s.code === where.code) || null;
      },
      create: async ({ data }) => {
        const sub = { id: ++nextSubjectId, isActive: true, ...data };
        subjects.push(sub);
        return sub;
      },
      upsert: async ({ where, update, create }) => {
        let existing = subjects.find((s) => s.code === where.code);
        if (existing) {
          Object.assign(existing, update);
          return existing;
        }
        existing = { id: ++nextSubjectId, isActive: true, ...create };
        subjects.push(existing);
        return existing;
      },
    },
    period: {
      findMany: async () => periods,
    },
    timetableSlot: {
      findMany: async ({ where = {} } = {}) => {
        return slots.filter((s) => {
          if (where.classId?.not !== undefined && s.classId === where.classId.not) return false;
          if (where.day !== undefined && s.day !== where.day) return false;
          if (where.id?.not !== undefined && s.id === where.id.not) return false;
          if (!matchesAcademicYear(s, where)) return false;
          if (Array.isArray(where.OR)) {
            const orMatch = where.OR.some((cond) => {
              if (cond.classId !== undefined) return s.classId === cond.classId;
              if (cond.facultyId?.in) return cond.facultyId.in.includes(s.facultyId);
              if (cond.batchBFacultyId?.in) return cond.batchBFacultyId.in.includes(s.batchBFacultyId);
              if (cond.facultyId?.not === null) return s.facultyId !== null;
              if (cond.batchBFacultyId?.not === null) return s.batchBFacultyId !== null;
              return false;
            });
            if (!orMatch) return false;
          }
          return true;
        });
      },
      deleteMany: async ({ where }) => {
        calls.push('timetableSlot.deleteMany');
        const before = slots.length;
        slots = slots.filter((s) => s.classId !== where.classId);
        return { count: before - slots.length };
      },
      createMany: async ({ data }) => {
        calls.push('timetableSlot.createMany');
        const inserted = data.map((d) => ({ id: ++nextSlotId, ...d }));
        slots.push(...inserted);
        return { count: inserted.length };
      },
    },
  };

  return db;
}

test('importTimetableJson: sample CSE file imports 24 slots', async () => {
  const db = createFakeDb();
  const result = await importTimetableJson(sampleCseJson, { db });

  assert.equal(result.importedSlotsCount, 24);
  assert.equal(db.slots.length, 24);
  assert.equal(result.classRoom.branch, 'CSE');
  assert.equal(result.classRoom.section, 'I');
  assert.equal(result.classRoom.academicYear, '2026-27');
  assert.equal(db.calls[0], '$transaction');
  assert.equal(db.calls[1], '$executeRaw');
  assert.ok(db.calls.includes('timetableSlot.createMany'));
});

test('importTimetableJson: teacher already booked elsewhere in same academic year raises ClashError', async () => {
  // Dr. G. Prasanthi (staff_id 1652) teaches CN on Tuesday 09:00-10:40 in sampleCseJson
  const bookedFaculty = { id: 50, staffId: '1652', name: 'Dr. G. Prasanthi', isActive: true };
  const otherClass = { id: 99, year: 2, branch: 'CSE', section: 'II', academicYear: '2026-27' };
  const existingSlot = {
    id: 1,
    classId: 99,
    day: 1, // Tuesday
    startTime: '09:00',
    endTime: '09:50',
    facultyId: 50,
    batchBFacultyId: null,
    class: otherClass,
    faculty: bookedFaculty,
  };

  const db = createFakeDb({
    initialClasses: [otherClass],
    initialFaculties: [bookedFaculty],
    initialSlots: [existingSlot],
  });

  await assert.rejects(
    () => importTimetableJson(sampleCseJson, { db }),
    (err) => {
      assert.ok(err instanceof ClashError);
      assert.equal(err.statusCode, 409);
      assert.equal(err.clashes[0].type, 'FACULTY_DOUBLE_BOOKED');
      return true;
    },
  );

  // Transaction rolled back: no slots deleted or added
  assert.equal(db.slots.length, 1);
  assert.equal(db.classes.length, 1);
});

test('importTimetableJson: checkClashes: false skips clash check', async () => {
  const bookedFaculty = { id: 50, staffId: '1652', name: 'Dr. G. Prasanthi', isActive: true };
  const otherClass = { id: 99, year: 2, branch: 'CSE', section: 'II', academicYear: '2026-27' };
  const existingSlot = {
    id: 1,
    classId: 99,
    day: 1,
    startTime: '09:00',
    endTime: '09:50',
    facultyId: 50,
    batchBFacultyId: null,
    class: otherClass,
    faculty: bookedFaculty,
  };

  const db = createFakeDb({
    initialClasses: [otherClass],
    initialFaculties: [bookedFaculty],
    initialSlots: [existingSlot],
  });

  const result = await importTimetableJson(sampleCseJson, { db, checkClashes: false });
  assert.equal(result.importedSlotsCount, 24);
  assert.equal(db.slots.length, 25);
});

test('academic year scoping: same teacher and time in 2025-26 and 2026-27 is not a clash', async () => {
  const bookedFaculty = { id: 50, staffId: '1652', name: 'Dr. G. Prasanthi', isActive: true };
  const priorYearClass = { id: 99, year: 2, branch: 'CSE', section: 'I', academicYear: '2025-26' };
  const priorYearSlot = {
    id: 1,
    classId: 99,
    day: 1, // Tuesday
    startTime: '09:00',
    endTime: '10:40',
    facultyId: 50,
    batchBFacultyId: null,
    class: priorYearClass,
    faculty: bookedFaculty,
  };

  const db = createFakeDb({
    initialClasses: [priorYearClass],
    initialFaculties: [bookedFaculty],
    initialSlots: [priorYearSlot],
  });

  // sampleCseJson is 2026-27 -> should NOT clash with 2025-26
  const result = await importTimetableJson(sampleCseJson, { db });
  assert.equal(result.importedSlotsCount, 24);

  // Also verify validateSlotNoClash & getFacultyBusyMap & detectExistingClashes
  // Check a 2026-27 class on Saturday 16:00-17:00 when faculty 50 is booked in 2025-26 at that exact time
  const satPriorSlot = {
    id: 2,
    classId: 99,
    day: 5, // Saturday
    startTime: '16:00',
    endTime: '17:00',
    facultyId: 50,
    batchBFacultyId: null,
    class: priorYearClass,
    faculty: bookedFaculty,
  };
  db.slots.push(satPriorSlot);

  const currentYearClass = result.classRoom;
  await validateSlotNoClash({
    slot: {
      classId: currentYearClass.id,
      day: 5,
      startTime: '16:00',
      endTime: '17:00',
      facultyId: 50,
      subjectId: null,
    },
    tx: db,
  });

  const busyMap = await getFacultyBusyMap({
    excludeClassId: currentYearClass.id,
    academicYear: '2026-27',
    tx: db,
  });
  assert.equal(busyMap[50], undefined);

  const crossYearClashes = detectExistingClashes([
    priorYearSlot,
    {
      id: 2,
      classId: currentYearClass.id,
      day: 1,
      startTime: '09:00',
      endTime: '10:40',
      facultyId: 50,
      class: currentYearClass,
      faculty: bookedFaculty,
    },
  ]);
  assert.equal(crossYearClashes.length, 0);
  const spellings = sameAcademicYearWhere('2026-27').class.academicYear.in;
  for (const spelling of ['2026-27', '2026-2027', '2026/27']) assert.ok(spellings.includes(spelling));
  assert.equal(spellings.includes('2025-26'), false);
  assert.deepEqual(sameAcademicYearWhere(null), {});
});

test('importWithin: rejects duplicate day and startTime with 400 before deleting existing slots', async () => {
  const existingClass = { id: 10, year: 2, branch: 'CSE', section: 'I', academicYear: '2026-27' };
  const existingSlot = { id: 1, classId: 10, day: 0, startTime: '09:00', endTime: '09:50', class: existingClass };
  const db = createFakeDb({
    initialClasses: [existingClass],
    initialSlots: [existingSlot],
  });

  const dupJson = structuredClone(sampleCseJson);
  dupJson.timetable.Monday.push({
    time: '09:00-09:50',
    subject: 'CN',
  });

  await assert.rejects(
    () => importWithin(db, dupJson),
    (err) => {
      assert.equal(err.status, 400);
      assert.equal(err.code, 'DUPLICATE_SLOT');
      assert.match(err.message, /Monday/);
      assert.match(err.message, /09:00/);
      return true;
    },
  );

  // deleteMany must not have been called
  assert.equal(db.calls.includes('timetableSlot.deleteMany'), false);
  assert.equal(db.slots.length, 1);
});

test('previewImportTimetableJson: reports added, removed, and changed slots, then rolls back', async () => {
  const existingClass = { id: 10, year: 2, branch: 'CSE', section: 'I', academicYear: '2026-27' };
  const db = createFakeDb({
    initialClasses: [existingClass],
    initialSlots: [{ id: 1, classId: 10, day: 0, startTime: '16:00', endTime: '17:00' }],
  });
  await importTimetableJson(sampleCseJson, { db });
  const stored = db.slots.length;

  const changed = structuredClone(sampleCseJson);
  changed.timetable.Monday[0].room = '9999';
  changed.timetable.Tuesday.pop();
  const [preview] = await previewImportTimetableJson([changed], { db });

  assert.equal(preview.changedCount, 1);
  assert.equal(preview.removedCount, 1);
  assert.equal(preview.addedCount, 0);
  assert.equal(preview.unchangedCount, 22);
  assert.equal(preview.clashes.length, 0);
  assert.equal(db.slots.length, stored);
});

test('generateIcsCalendar: produces valid VCALENDAR output with Asia/Kolkata events', () => {
  const ics = generateIcsCalendar({
    title: 'II Year · CSE I',
    events: [
      {
        uid: 'test-1@griet',
        date: '2026-12-29',
        startTime: '09:00',
        endTime: '09:50',
        summary: 'Computer Networks',
        location: 'Room 1302',
      },
    ],
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;TZID=Asia\/Kolkata:20261229T090000/);
  assert.match(ics, /SUMMARY:Computer Networks/);
  assert.match(ics, /END:VCALENDAR/);
});

test('semester scoping: same teacher and time in Semester I and Semester II of same academic year is not a clash', async () => {
  // sampleCseJson has semester "II Year I Semester" and Dr. G. Prasanthi (staff_id 1652) on Tuesday 09:00-10:40
  const bookedFaculty = { id: 50, staffId: '1652', name: 'Dr. G. Prasanthi', isActive: true };
  const sem2Class = {
    id: 99,
    year: 3,
    branch: 'CSE',
    section: 'II',
    academicYear: '2026-27',
    semester: 'III Year II Semester',
  };
  const existingSlot = {
    id: 1,
    classId: 99,
    day: 1,
    startTime: '09:00',
    endTime: '09:50',
    facultyId: 50,
    batchBFacultyId: null,
    class: sem2Class,
    faculty: bookedFaculty,
  };

  const db = createFakeDb({
    initialClasses: [sem2Class],
    initialFaculties: [bookedFaculty],
    initialSlots: [existingSlot],
  });

  const result = await importTimetableJson(sampleCseJson, { db });
  assert.equal(result.importedSlotsCount, 24);
});

test('semester scoping: same teacher and time across different years in the same semester IS a clash', async () => {
  const bookedFaculty = { id: 50, staffId: '1652', name: 'Dr. G. Prasanthi', isActive: true };
  const sem1Class = {
    id: 99,
    year: 3,
    branch: 'CSE',
    section: 'II',
    academicYear: '2026-27',
    semester: 'III Year I Semester',
  };
  const existingSlot = {
    id: 1,
    classId: 99,
    day: 1,
    startTime: '09:00',
    endTime: '09:50',
    facultyId: 50,
    batchBFacultyId: null,
    class: sem1Class,
    faculty: bookedFaculty,
  };

  const db = createFakeDb({
    initialClasses: [sem1Class],
    initialFaculties: [bookedFaculty],
    initialSlots: [existingSlot],
  });

  await assert.rejects(
    () => importTimetableJson(sampleCseJson, { db }),
    (err) => {
      assert.ok(err instanceof ClashError);
      assert.equal(err.clashes[0].type, 'FACULTY_DOUBLE_BOOKED');
      return true;
    },
  );
});
