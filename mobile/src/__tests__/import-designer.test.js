import * as XLSX from 'xlsx';
import { buildDesignerRow, buildSpanOptions, computeFacultyLoad, facultyConflict, isSlotClashing } from '../utils/designer';
import { convertExcelBase64, formatUploadError, parseTimetableJsonPreview } from '../utils/timetableImport';

describe('JSON timetable import preview (UploadTimetableModal)', () => {
  it('reports syntax and schema errors with the web wording', () => {
    expect(parseTimetableJsonPreview('{').error).toMatch(/^Invalid JSON syntax:/);
    expect(parseTimetableJsonPreview('[]').error).toBe('The selected JSON array is empty.');
    expect(parseTimetableJsonPreview('{"branch":"CSE"}').error).toBe('JSON must include "semester", "branch", "working_hours", and "timetable".');
    expect(parseTimetableJsonPreview('[{"semester":"x","branch":"y","timetable":{},"working_hours":{}}, {}]').error).toMatch(/^Entry #2/);
  });
  it('previews single and batch files', () => {
    const one = { semester: 'II Year I Semester', branch: 'CSE I', timetable: { Monday: [], Tuesday: [] }, working_hours: { periods: [1, 2, 3] }, courses: [{}, {}], academic_year: '2026-27' };
    expect(parseTimetableJsonPreview(JSON.stringify(one)).preview).toMatchObject({ isBatch: false, totalDays: 2, totalPeriods: 3, totalCourses: 2, academicYear: '2026-27' });
    expect(parseTimetableJsonPreview(JSON.stringify([one, one])).preview).toMatchObject({ isBatch: true, batchCount: 2, totalCourses: 4 });
  });
  it('flattens batch upload errors instead of printing [object Object]', () => {
    const err = { message: 'Validation failed for 1 of 1 timetable entries', fields: [{ index: 0, errors: { academic_year: ['Invalid input'], working_hours: ['At least one period definition is required', 'x'] } }] };
    expect(formatUploadError(err, 'x')).toBe(
      'Validation failed for 1 of 1 timetable entries — Entry #1: academic_year: Invalid input; working_hours: At least one period definition is required, x'
    );
  });
  it('appends backend field errors', () => {
    expect(formatUploadError({ message: 'Invalid faculty data', fields: { email: ['Invalid email address'] } }, 'x')).toBe('Invalid faculty data — email: Invalid email address');
  });
});

describe('Excel conversion (shared web converter via SheetJS)', () => {
  function workbookBase64() {
    const rows = [
      ['GOKARAJU RANGARAJU INSTITUTE OF ENGINEERING AND TECHNOLOGY'],
      ['B.Tech DS  II Year I Semester  Section A   A.Y. 2026-27   w.e.f. 07-07-2026'],
      [],
      [],
      ['', 1, 2, 3, '', 4],
      ['DAY', '9:00-9:50', '9:50-10:40', '10:40-11:30', '11:30-12:10', '12:10-1:00', 'THEORY', 'LAB'],
      ['MONDAY', 'CN', 'CN', 'AI', '', 'ML', '1302', 'CN LAB: 2201'],
      ['TUESDAY', 'AI', 'ML', 'CN', '', 'AI', '1302', ''],
      ['WEDNESDAY', 'ML', 'AI', 'CN', '', 'CN', '1302', ''],
      ['THURSDAY', 'CN', 'AI', 'ML', '', 'AI', '1302', ''],
      ['FRIDAY', 'AI', 'CN', 'ML', '', 'ML', '1302', ''],
      ['SATURDAY', 'ML', 'ML', 'AI', '', 'CN', '1302', ''],
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'II-DS-A');
    return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
  }

  it('parses periods, lunch, rooms and day sessions', () => {
    const { classes, error } = convertExcelBase64(workbookBase64());
    expect(error).toBe('');
    expect(classes).toHaveLength(1);
    const c = classes[0];
    expect(c.academic_year).toBe('2026-27');
    expect(c.semester).toBe('II Year I Semester');
    expect(c.working_hours.lunch).toBe('11:30-12:10');
    expect(c.working_hours.periods.map((p) => p.time)).toEqual(['09:00-09:50', '09:50-10:40', '10:40-11:30', '12:10-13:00']);
    const monday = c.timetable.Monday;
    expect(monday[0]).toMatchObject({ subject: 'CN' });
    expect(monday.some((s) => s.subject === 'LUNCH')).toBe(true);
  });

  it('rejects workbooks without a timetable', () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['hello']]), 'Sheet1');
    const { classes, error } = convertExcelBase64(XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }));
    expect(classes).toBeNull();
    expect(error).toMatch(/^Could not extract timetable data/);
  });
});

describe('designer helpers', () => {
  const periods = [
    { startTime: '09:00', endTime: '09:50' },
    { startTime: '09:50', endTime: '10:40' },
    { startTime: '10:40', endTime: '11:30' },
    { startTime: '11:30', endTime: '12:20' },
  ];
  it('span options cap at 3 periods and end of day', () => {
    expect(buildSpanOptions(periods, '09:00').map((o) => o.label)).toEqual(['1 Period (09:00–09:50)', '2 Periods [Lab] (09:00–10:40)', '3 Periods [Lab] (09:00–11:30)']);
    expect(buildSpanOptions(periods, '11:30')).toHaveLength(1);
  });
  it('busy faculty conflict uses day + overlap', () => {
    const busy = { 7: [{ day: 3, startTime: '09:50', endTime: '10:40', classLabel: 'Y2 - CSE - I' }] };
    expect(facultyConflict(busy, 7, { day: 3, startTime: '09:00', endTime: '10:40' }).classLabel).toBe('Y2 - CSE - I');
    expect(facultyConflict(busy, 7, { day: 2, startTime: '09:00', endTime: '10:40' })).toBeNull();
    expect(facultyConflict(busy, 8, { day: 3, startTime: '09:00', endTime: '10:40' })).toBeNull();
  });
  it('grid rows merge spans; clashes and load are computed like the web', () => {
    const lab = { day: 0, startTime: '09:00', endTime: '10:40', facultyId: 1, faculty: { name: 'A' }, batchBFacultyId: 2, batchBFaculty: { name: 'B' }, subject: { code: 'LAB' } };
    const row = buildDesignerRow([lab], periods);
    expect(row.map((c) => c.span)).toEqual([2, 1, 1]);
    expect(isSlotClashing({ clashes: [{ day: 0, candidate: { startTime: '09:00' } }] }, 0, lab)).toBe(true);
    const load = computeFacultyLoad({ slots: [lab] }, periods);
    expect(load.map((f) => [f.name, f.periods])).toEqual([
      ['A', 2],
      ['B', 2],
    ]);
  });
});
