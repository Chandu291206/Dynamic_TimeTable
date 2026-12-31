const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const frontendXlsxUrl = pathToFileURL(
  path.join(__dirname, '../../frontend/node_modules/xlsx/xlsx.mjs'),
).href;

const { timetableJsonSchema } = require('../src/validators/timetable-json.schema');
const { parseClassInfo } = require('../src/services/timetable-json.service');

// The upload screen converts in the browser, so test the frontend module
const converterUrl = pathToFileURL(
  path.join(__dirname, '../../frontend/src/utils/excelTimetableConverter.js'),
).href;

async function sampleWorkbook() {
  const XLSX = await import(frontendXlsxUrl);
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Department of Mechanical Engineering'],
    ['AY: 2026-27     II BTech II Semester     w.e.f : 02.01.2027'],
    ['Day/TIME', '9:00-9:50', '9:50-10:40', '10:40-11:30', '11:30-12:10', '12:10-1:00', 'Room Numbers'],
    ['Monday', 'TE LAB', null, null, null, 'MTM', 'Theory', 4301],
    ['Tuesday', 'MTM', null, 'ES', null, 'ES', 'II Year Co-ordinator'],
    ['Wednesday', 'ES', 'ES', 'MTM', null, null, 'Dr A'],
    [],
    ['SUBJ CODE', 'Subject Name', 'CODE', 'Faculty Name'],
    ['GR25A1', 'Thermal Engineering LAB', 'KSK & SA', 'Dr K (101) & Mrs S\r\n(102)'],
    ['GR25A2', 'Machine Tools and Metrology', 'RRG', 'Dr R (Mr.R-103)'],
    ['GR25A3', 'Environmental Science', 'BRK', 'Mr B'],
  ]);
  const range = (ref) => XLSX.utils.decode_range(ref);
  sheet['!merges'] = [range('B4:D4'), range('B5:C5'), range('E4:E6')];
  return { SheetNames: ['F II-I'], Sheets: { 'F II-I': sheet } };
}

test('converts a sheet with an unlabelled lunch column and initials as codes', async () => {
  const { convertTimetableWorkbook } = await import(converterUrl);
  const [result] = convertTimetableWorkbook(await sampleWorkbook(), 'II - II SEM.xlsx');

  // "Mr B" has no staff ID, so the file is converted but refused
  const refused = timetableJsonSchema.safeParse(result);
  assert.equal(refused.success, false);
  assert.match(refused.error.flatten().fieldErrors.courses[0], /Staff ID missing for Mr B$/);
  const complete = result.courses.map((c) => (c.faculty === 'Mr B' ? { ...c, staff_id: '104' } : c));
  assert.equal(timetableJsonSchema.safeParse({ ...result, courses: complete }).success, true);
  assert.deepEqual(parseClassInfo(result.semester, result.branch), { year: 2, branch: 'MECH', section: 'A' });
  assert.equal(result.semester, 'II Year II Semester');
  assert.equal(result.effective_from, '02-01-2027');
  assert.equal(result.working_hours.lunch, '11:30-12:10');
  assert.deepEqual(result.timetable.Monday.map((s) => [s.time, s.subject]), [
    ['09:00-11:30', 'TE LAB'],
    ['11:30-12:10', 'LUNCH'],
    ['12:10-13:00', 'MTM'],
  ]);
  assert.equal(result.classroom.theory.Monday, '4301');
  assert.equal(result.classroom.year_coordinator, 'Dr A');
  assert.equal('class_coordinator' in result.classroom, false);
  assert.deepEqual(result.courses.map((c) => c.shortform), ['TE LAB', 'MTM', 'ES']);
  assert.deepEqual(result.courses[0].faculty.map((f) => f.staff_id), ['101', '102']);
  assert.equal(result.courses[1].staff_id, '103');
});

for (const templateName of ['Timetable_Upload_Template.xlsx', 'Timetable_Upload_Template_Styled.xlsx']) {
  test(`converts ${templateName} cleanly`, async () => {
    const XLSX = await import(frontendXlsxUrl);
    const { convertTimetableWorkbook } = await import(converterUrl);
    const filePath = path.join(__dirname, '../../docs', templateName);
    const buf = fs.readFileSync(filePath);
    const workbook = XLSX.read(buf, { type: 'buffer' });
    const results = convertTimetableWorkbook(workbook, templateName);
    assert.ok(Array.isArray(results) && results.length > 0);
    for (const entry of results) {
      assert.ok(entry.academic_year);
      assert.ok(entry.semester);
      assert.ok(entry.branch);
      assert.ok(entry.timetable && Object.keys(entry.timetable).length > 0);
    }
  });
}

test('"I Year II Semester" is year 1, not year 2', () => {
  assert.equal(parseClassInfo('I Year II Semester', 'CSE Section A').year, 1);
});
