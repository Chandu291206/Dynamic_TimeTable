const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ClashError,
  assertNoClashes,
  buildEffectiveDateSlots,
} = require('../src/services/clash.service');

test('override clashes: busy teacher in another class on that date gives ClashError (409)', () => {
  const otherRecurringSlots = [
    {
      id: 10,
      classId: 2,
      day: 0,
      startTime: '09:00',
      endTime: '09:50',
      facultyId: 50,
      batchBFacultyId: null,
      class: { id: 2, year: 2, branch: 'CSE', section: 'II', academicYear: '2026-27' },
      faculty: { id: 50, name: 'Dr. Rao' },
    },
  ];

  const effectiveOtherSlots = buildEffectiveDateSlots({
    recurringSlots: otherRecurringSlots,
    overrides: [],
    day: 0,
  });

  assert.throws(
    () =>
      assertNoClashes({
        candidateSlots: [
          { classId: 1, day: 0, startTime: '09:00', endTime: '09:50', facultyId: 50, batchBFacultyId: null },
        ],
        existingSlots: effectiveOtherSlots,
      }),
    (err) => {
      assert.ok(err instanceof ClashError);
      assert.equal(err.statusCode, 409);
      assert.equal(err.clashes[0].type, 'FACULTY_DOUBLE_BOOKED');
      return true;
    },
  );
});

test('override clashes: Batch B teacher busy in another class gives ClashError (409)', () => {
  const effectiveOtherSlots = buildEffectiveDateSlots({
    recurringSlots: [
      {
        id: 11,
        classId: 2,
        day: 1,
        startTime: '10:40',
        endTime: '11:30',
        facultyId: 60,
        batchBFacultyId: null,
        class: { id: 2, year: 2, branch: 'CSE', section: 'II', academicYear: '2026-27' },
        faculty: { id: 60, name: 'Prof. Kumar' },
      },
    ],
    overrides: [],
    day: 1,
  });

  assert.throws(
    () =>
      assertNoClashes({
        candidateSlots: [
          { classId: 1, day: 1, startTime: '10:40', endTime: '11:30', facultyId: 70, batchBFacultyId: 60 },
        ],
        existingSlots: effectiveOtherSlots,
      }),
    (err) => err instanceof ClashError && err.statusCode === 409,
  );
});

test('override clashes: teacher freed by another class override on that date is allowed', () => {
  const otherRecurringSlots = [
    {
      id: 10,
      classId: 2,
      day: 0,
      startTime: '09:00',
      endTime: '09:50',
      facultyId: 50,
      batchBFacultyId: null,
      class: { id: 2, year: 2, branch: 'CSE', section: 'II', academicYear: '2026-27' },
      faculty: { id: 50, name: 'Dr. Rao' },
    },
  ];

  // Class 2 has an override replacing faculty 50 with faculty 88 (or null) on that date
  const otherDateOverrides = [
    {
      id: 99,
      classId: 2,
      startTime: '09:00',
      endTime: '09:50',
      facultyId: 88,
      batchBFacultyId: null,
      createdAt: '2026-12-30T08:00:00Z',
      class: { id: 2, year: 2, branch: 'CSE', section: 'II', academicYear: '2026-27' },
      faculty: { id: 88, name: 'Dr. Mehta' },
    },
  ];

  const effectiveOtherSlots = buildEffectiveDateSlots({
    recurringSlots: otherRecurringSlots,
    overrides: otherDateOverrides,
    day: 0,
  });

  // Faculty 50 is now free -> allowed
  assert.doesNotThrow(() =>
    assertNoClashes({
      candidateSlots: [
        { classId: 1, day: 0, startTime: '09:00', endTime: '09:50', facultyId: 50, batchBFacultyId: null },
      ],
      existingSlots: effectiveOtherSlots,
    }),
  );

  // Faculty 88 is now busy -> 409
  assert.throws(
    () =>
      assertNoClashes({
        candidateSlots: [
          { classId: 1, day: 0, startTime: '09:00', endTime: '09:50', facultyId: 88, batchBFacultyId: null },
        ],
        existingSlots: effectiveOtherSlots,
      }),
    (err) => err instanceof ClashError && err.statusCode === 409,
  );
});
