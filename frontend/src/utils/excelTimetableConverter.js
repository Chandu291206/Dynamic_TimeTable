// Converts departmental timetable workbooks into the JSON accepted by the import API.
// Layout is read from the sheet itself (header text and merged cells), because
// every department arranges rooms, coordinators and lunch differently.
import * as XLSX from 'xlsx'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TIME_RANGE = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DEPARTMENTS = [
  [/AI\s*&?\s*ML|ARTIFICIAL INTELLIGENCE/i, 'AIML'],
  [/CSBS|BUSINESS SYSTEM/i, 'CSBS'],
  [/DATA SCIENCE|\(\s*DS\s*\)/i, 'DS'],
  [/ELECTRICAL/i, 'EEE'],
  [/ELECTRONICS AND COMM|\bECE\b/i, 'ECE'],
  [/MECHANICAL/i, 'MECH'],
  [/CIVIL/i, 'CIVIL'],
  [/INFORMATION TECH|\bIT\b/i, 'IT'],
  [/COMPUTER SCIENCE|\bCSE\b/i, 'CSE'],
]

export function cleanStr(val) {
  if (val === null || val === undefined) return ''
  return String(val).replace(/\s+/g, ' ').trim()
}

const pad = (n) => String(n).padStart(2, '0')

// College hours: 1:00 to 7:59 are afternoon.
const to24 = (h, m) => `${pad(Number(h) >= 1 && Number(h) <= 7 ? Number(h) + 12 : Number(h))}:${m}`

export function parseTime24(text) {
  const m = cleanStr(text).match(TIME_RANGE)
  return m ? `${to24(m[1], m[2])}-${to24(m[3], m[4])}` : ''
}

/** Returns every date found in a cell, formatted DD-MM-YYYY. */
export function parseDates(val) {
  if (typeof val === 'number') {
    // Excel serial dates, converted without XLSX.SSF (absent from some builds)
    const d = new Date(Math.round((val - 25569) * 86400000))
    return [`${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`]
  }
  const found = []
  const re = /(\d{1,2})(?:\s*(?:st|nd|rd|th))?(?:\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*|\s+([A-Za-z]{3,9})\.?,?\s+)(\d{4}|\d{2})/g
  for (const m of cleanStr(val).matchAll(re)) {
    const month = m[2] ? Number(m[2]) : MONTHS.indexOf(m[3].slice(0, 3).toLowerCase()) + 1
    if (month < 1 || month > 12) continue
    found.push(`${pad(m[1])}-${pad(month)}-${m[4].length === 2 ? `20${m[4]}` : m[4]}`)
  }
  return found
}

export function parseFaculty(value) {
  const list = cleanStr(value)
    .split(/\s*[/&]\s*|(?<!\b(?:Batch\s*)?[AB][12]?)\s+-\s+(?=(?:Dr|Mr|Ms|Mrs|Prof)\b)/i)
    .map((part) => part.replace(/^(?:Batch\s*)?[AB][12]?\s*[-–:]\s*/i, '').trim())
    .map((part) => {
      // "Name (Mr.ABC-929)", "Name (929)" and a missing opening bracket all give 929
      const id = part.match(/(?:\(([^()]*)\)|[\s-]\(?\s*(\d{3,5}))\s*\)?\s*$/)
      if (!id) return { name: part.trim() }
      const raw = (id[1] ?? id[2]).trim()
      const digits = raw.match(/\d{3,5}$/)
      const name = part.slice(0, id.index).trim()
      if (!/\d/.test(raw)) return { name: part.trim() }
      return { name, staff_id: digits ? digits[0] : raw }
    })
    .filter((f) => f.name)

  if (list.length === 0) return { faculty: '' }
  if (list.length === 1) {
    return { faculty: list[0].name, ...(list[0].staff_id ? { staff_id: list[0].staff_id } : {}) }
  }
  return { faculty: list }
}

/** Grid indexed from A1, so row and column numbers line up with merged ranges. */
function readGrid(sheet) {
  if (!sheet?.['!ref']) return null
  const range = XLSX.utils.decode_range(sheet['!ref'])
  range.s = { r: 0, c: 0 }
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: true, defval: null, range })
  const mergeAt = new Map()
  for (const m of sheet['!merges'] || []) {
    for (let r = m.s.r; r <= m.e.r; r++) {
      for (let c = m.s.c; c <= m.e.c; c++) mergeAt.set(`${r},${c}`, m)
    }
  }
  return {
    rows,
    mergeAt,
    // Excel hides whatever sits under a merge, so ignore those cells
    text(r, c) {
      const m = mergeAt.get(`${r},${c}`)
      if (m && (m.s.r !== r || m.s.c !== c)) return ''
      return cleanStr(rows[r]?.[c])
    },
  }
}

function findLayout(grid) {
  for (let r = 0; r < Math.min(30, grid.rows.length); r++) {
    const row = grid.rows[r] || []
    const dayCol = row.findIndex((v) => /^DAY\b/i.test(cleanStr(v)))
    if (dayCol === -1) continue
    const timeCols = row.map((v, c) => (TIME_RANGE.test(cleanStr(v)) ? c : -1)).filter((c) => c > dayCol)
    if (timeCols.length === 0) continue

    const dayRows = []
    for (let d = r + 1; d < Math.min(r + 12, grid.rows.length); d++) {
      const label = cleanStr(grid.rows[d]?.[dayCol]).toUpperCase()
      const day = DAYS.find((name) => label.startsWith(name.slice(0, 3).toUpperCase()))
      if (day) dayRows.push({ r: d, day })
    }
    if (dayRows.length === 0) continue
    return { headerRow: r, dayCol, timeCols, dayRows }
  }
  return null
}

/** Ordered columns of the timetable, one of which may be marked as lunch. */
function findColumns(grid, { headerRow, timeCols, dayRows }) {
  const cols = []
  for (let c = timeCols[0]; c <= timeCols[timeCols.length - 1]; c++) {
    const header = cleanStr(grid.rows[headerRow]?.[c])
    const texts = [header, cleanStr(grid.rows[headerRow - 1]?.[c]), ...dayRows.map((d) => grid.text(d.r, c))]
    const lunchText = texts.find((t) => /^LUNCH/i.test(t))
    if (!timeCols.includes(c) && !lunchText) continue
    cols.push({ c, time: parseTime24(header), isLunch: Boolean(lunchText), lunchText })
  }

  // Unlabelled lunch: a column left empty all week (usually one tall merged cell)
  if (!cols.some((col) => col.isLunch)) {
    const empty = cols.slice(1, -1).find((col) =>
      dayRows.every(({ r }) => {
        const m = grid.mergeAt.get(`${r},${col.c}`)
        return !cleanStr(grid.rows[r]?.[col.c]) && (!m || m.s.c === col.c)
      })
    )
    if (empty) empty.isLunch = true
  }

  // A "LUNCH" header with no time takes it from the cell text, else the gap around it
  cols.forEach((col, i) => {
    if (col.time || !col.isLunch) return
    col.time =
      parseTime24(col.lunchText) ||
      `${cols[i - 1]?.time.split('-')[1] || '12:20'}-${cols[i + 1]?.time.split('-')[0] || '13:00'}`
  })
  return cols.filter((col) => col.time)
}

function readDay(grid, r, cols) {
  const sessions = []
  let current = null
  let coveredTo = -1

  for (const col of cols) {
    if (col.isLunch) {
      sessions.push({ time: col.time, subject: 'LUNCH' })
      current = null
      continue
    }
    const [start, end] = col.time.split('-')
    const period = cols.filter((x) => !x.isLunch).indexOf(col) + 1
    let value = grid.text(r, col.c)
    const merge = grid.mergeAt.get(`${r},${col.c}`)
    if (value) coveredTo = merge ? merge.e.c : col.c
    else if (col.c <= coveredTo && current) value = current.subject

    if (!value) {
      current = null
    } else if (current && current.subject === value) {
      current.time = `${current.time.split('-')[0]}-${end}`
      current.periods.push(period)
    } else {
      current = { time: `${start}-${end}`, periods: [period], subject: value }
      sessions.push(current)
    }
  }
  return sessions
}

/** Rooms and coordinators sit to the right of the timetable, in varying shapes. */
function readSidePanel(grid, { headerRow, dayRows }, lastCol) {
  const theory = {}
  const labs = {}
  const info = {}
  const lastRow = dayRows[dayRows.length - 1].r
  const isRoom = (t) => /^\d{3,4}(\s*[/,&]\s*\d{1,4})*$/.test(t)
  let theoryColumn = -1

  for (let r = Math.max(0, headerRow - 1); r <= lastRow; r++) {
    for (let c = lastCol + 1; c < (grid.rows[r]?.length || 0); c++) {
      const raw = String(grid.rows[r][c] ?? '')
      const text = grid.text(r, c)
      if (!text) continue

      if (/^THEORY/i.test(text)) {
        const next = grid.text(r, c + 1)
        if (isRoom(next)) dayRows.forEach((d) => (theory[d.day] = next))
        else theoryColumn = c
        continue
      }
      if (/^LABS?$/i.test(text) && isRoom(grid.text(r, c + 1))) {
        labs.Labs = grid.text(r, c + 1)
        continue
      }

      const coordinator = text.match(/(Class|Year)\s*Co-?\s*ordinator\s*:?\s*(.*)$/i)
      if (coordinator) {
        let name = coordinator[2].trim()
        // Name written in a lower cell rather than the same one
        for (let k = r + 1; !name && k <= Math.min(r + 3, lastRow); k++) name = grid.text(k, c)
        if (name) info[`${coordinator[1].toLowerCase()}_coordinator`] = name
        continue
      }

      for (const line of raw.split(/[\r\n]+|\s{3,}/)) {
        const lab = cleanStr(line).match(/^(.*\bLAB)\s*:\s*(.+)$/i)
        if (lab) labs[lab[1]] = lab[2]
      }
    }
  }

  if (theoryColumn !== -1) {
    for (const d of dayRows) {
      const room = grid.text(d.r, theoryColumn)
      if (isRoom(room)) theory[d.day] = room
    }
  }
  return { theory, labs, ...info }
}

function readCourses(grid, fromRow) {
  const headerRow = grid.rows.findIndex(
    (row, r) => r > fromRow && row?.some((v) => /^(Course|Subj(ect)?)\s*Code/i.test(cleanStr(v)))
  )
  if (headerRow === -1) return []

  const header = grid.rows[headerRow].map(cleanStr)
  const find = (re) => header.findIndex((h) => re.test(h))
  const codeCol = find(/^(Course|Subj(ect)?)\s*Code/i)
  const shortCol = find(/short\s*form|^code$|^course$/i)
  const nameCol = find(/(course|subject)\s*name/i)
  const facultyCol = find(/faculty/i)

  const courses = []
  for (let r = headerRow + 1; r < grid.rows.length; r++) {
    const code = grid.text(r, codeCol)
    const short = shortCol === -1 ? '' : grid.text(r, shortCol)
    const name = nameCol === -1 ? '' : grid.text(r, nameCol)
    const isCourse = /\d|^VAC$/i.test(code) || (!code && short && name)
    if (!isCourse || !(name || short)) continue
    courses.push({
      course_code: code || short,
      shortform: short || code,
      course_name: name || short,
      ...parseFaculty(facultyCol === -1 ? '' : grid.text(r, facultyCol)),
    })
  }
  return courses
}

function readCalendar(grid, fromRow) {
  let col = -1
  let row = fromRow
  for (; row < grid.rows.length && col === -1; row++) {
    col = (grid.rows[row] || []).findIndex((v) => /^(Academic\s+)?Almanac/i.test(cleanStr(v)))
  }
  if (col === -1) return []

  const events = []
  for (let r = row; r < grid.rows.length; r++) {
    const event = grid.text(r, col)
    if (!event) continue
    let dates = []
    for (let c = col + 1; c < (grid.rows[r]?.length || 0) && dates.length === 0; c++) {
      if (grid.text(r, c)) dates = parseDates(grid.rows[r][c])
    }
    if (dates.length === 0) continue
    if (dates.length > 1) events.push({ event, start_date: dates[0], end_date: dates[1] })
    else if (/submission|before|deadline/i.test(event)) events.push({ event, deadline: dates[0] })
    else events.push({ event, date: dates[0] })
  }
  return events
}

// "CSE-I" or "CSE - A", but not the semester in "CIVIL - I Sem"
const SECTION_AFTER_BRANCH = /\b(?:AIML|CSBS|CSE|DS|ECE|EEE|IT|MECH|CIVIL)\s*-\s*([A-Z])\b(?!\s*(?:Sem|Year))/

/** First pair of consecutive years, as YYYY-YY. Dates such as 2026-12 do not qualify. */
function findAcademicYear(text) {
  for (const m of text.matchAll(/(?<!\d)(20\d{2})\s*[-/\u2013]\s*((?:20)?\d{2})(?!\d)/g)) {
    const end = m[2].slice(-2)
    if (Number(end) === (Number(m[1]) + 1) % 100) return `${m[1]}-${end}`
  }
  return undefined
}

function readIdentity(grid, headerRow, sheetName, fileName) {
  const lines = grid.rows
    .slice(0, headerRow)
    .flatMap((row) => (row || []).flatMap((v) => String(v ?? '').split(/[\r\n]+/)))
    .map(cleanStr)
    .filter(Boolean)
  const header = lines.join(' | ')
  const file = fileName.replace(/\.[^.]+$/, '')
  // "IV -II SEM" style used in file names when the sheet omits the year
  const fromFile = file.match(/\b(IV|III|II|I)\s*-\s*(II|I)\b/)

  const year = (
    header.match(/\b(IV|III|II|I)\s*(?:Year|Yr|B\.?\s*Tech)/i)?.[1] ||
    fromFile?.[1] ||
    file.match(/\b(IV|III|II|I)\s*(?:Year|Yr)/i)?.[1] ||
    sheetName.trim().match(/^(IV|III|II|I)\b/)?.[1] ||
    ''
  ).toUpperCase()

  const sem = (header.match(/\b(II|I)\s*-?\s*Sem/i)?.[1] || fromFile?.[2] || file.match(/\b(II|I)\s*Sem/i)?.[1] || '').toUpperCase()

  const department = header.match(/Department of ([^|]+)/i)?.[1] || `${header} ${sheetName} ${file}`
  const branch = DEPARTMENTS.find(([re]) => re.test(department))?.[1] || cleanStr(department).slice(0, 40)

  const section = (
    header.match(/Section\s*:?\s*-?\s*([A-Z])\b/i)?.[1] ||
    header.match(SECTION_AFTER_BRANCH)?.[1] ||
    sheetName.trim().match(SECTION_AFTER_BRANCH)?.[1] ||
    sheetName.trim().match(/-\s*([A-H])$/)?.[1] ||
    'A'
  ).toUpperCase()

  const wef = header.match(/w\.?\s*e\.?\s*f\.?\s*[:-]?\s*([^|]{6,20})/i)?.[1]

  return {
    year,
    sem,
    branch,
    section,
    academicYear: findAcademicYear(header),
    fileAcademicYear: findAcademicYear(file),
    effectiveFrom: wef ? parseDates(wef)[0] : undefined,
  }
}

// "CAA3D Lab", "CAA3D L" and "caa3dlab" all compare equal
const key = (s) => cleanStr(s).toUpperCase().replace(/\bLAB(ORATORY)?\b/g, 'L').replace(/[^A-Z0-9]/g, '')

function acronyms(name) {
  const lab = /\blab(oratory)?\b/i.test(name) ? 'L' : ''
  const words = name.replace(/\blab(oratory)?\b/gi, '').match(/[A-Za-z0-9]+/g) || []
  return [['and'], ['and', 'of']].map(
    (skip) => words.filter((w) => !skip.includes(w.toLowerCase())).map((w) => w[0].toUpperCase()).join('') + lab
  )
}

/**
 * Some sheets list faculty initials in the code column, or spell a lab two ways.
 * Makes timetable cells and course shortforms use the same text, so the importer
 * can attach faculty. Returns the cells that match no course.
 */
function linkSubjects(timetable, courses) {
  const sessions = Object.values(timetable).flat().filter((s) => s.subject !== 'LUNCH')
  // "CN (1303)" is the subject CN in room 1303
  for (const s of sessions) {
    const m = s.subject.match(/^(.*?\S)\s*\(\s*(\d{3,4}(?:\s*\/\s*\d{1,4})?)\s*\)$/)
    if (m) Object.assign(s, { subject: m[1], room: m[2] })
  }
  const labels = [...new Set(sessions.map((s) => s.subject))]
  const matchers = [
    (label, c) => cleanStr(c.shortform).toUpperCase() === label.toUpperCase(),
    (label, c) => key(c.shortform) === key(label) || key(c.course_name) === key(label),
    (label, c) => acronyms(c.course_name).includes(key(label)),
    (label, c) => `${key(c.shortform)}L` === key(label),
  ]

  const unmatched = []
  const exact = new Set(courses.filter((c) => labels.some((l) => matchers[0](l, c))))
  const rename = new Map()
  for (const label of labels) {
    let course
    for (const matches of matchers) {
      const found = courses.filter((c) => matches(label, c))
      if (found.length === 1) course = found[0]
      if (found.length) break
    }
    if (!course) {
      unmatched.push(label)
      continue
    }
    if (!exact.has(course)) {
      course.shortform = label
      exact.add(course)
    }
    rename.set(label, course.shortform)
  }
  for (const s of sessions) s.subject = rename.get(s.subject) || s.subject
  return unmatched
}

export function parseTimetableSheet(sheet, sheetName, fileName = '') {
  const grid = readGrid(sheet)
  const layout = grid && findLayout(grid)
  if (!layout) return null

  const cols = findColumns(grid, layout)
  const periods = cols.filter((c) => !c.isLunch).map((c, i) => ({ period: i + 1, time: c.time }))
  const lunch = cols.find((c) => c.isLunch)

  const timetable = {}
  for (const { r, day } of layout.dayRows) timetable[day] = readDay(grid, r, cols)

  const lastDayRow = layout.dayRows[layout.dayRows.length - 1].r
  const courses = readCourses(grid, lastDayRow)
  const id = readIdentity(grid, layout.headerRow, sheetName, fileName)
  const unmatched = linkSubjects(timetable, courses)

  // Guessing any of these could overwrite a different class, so they block the import
  const errors = []
  if (!id.year) errors.push('Year not found in the sheet header')
  if (!id.sem) errors.push('Semester not found in the sheet header')
  if (!id.academicYear) errors.push('Academic year not found in the sheet header (for example "AY: 2026-27")')

  const warnings = []
  if (id.academicYear && id.fileAcademicYear && id.academicYear !== id.fileAcademicYear) {
    warnings.push(`Sheet says ${id.academicYear} but the file name says ${id.fileAcademicYear}`)
  }
  if (!id.effectiveFrom) warnings.push('"w.e.f." date not found, used today')
  if (!lunch) warnings.push('No lunch column found')
  if (courses.length === 0) warnings.push('No course table found')
  if (unmatched.length) warnings.push(`No course or faculty listed for: ${unmatched.join(', ')}`)

  return {
    academic_year: id.academicYear || '',
    semester: `${id.year || 'I'} Year ${id.sem || 'I'} Semester`,
    branch: `${id.branch} Section ${id.section}`,
    effective_from: id.effectiveFrom || parseDates(new Date().toLocaleDateString('en-GB'))[0],
    classroom: readSidePanel(grid, layout, cols[cols.length - 1].c),
    working_hours: { periods, lunch: lunch?.time || '12:20-13:00' },
    timetable,
    courses,
    academic_calendar: readCalendar(grid, lastDayRow),
    warnings,
    errors,
  }
}

export function convertTimetableWorkbook(workbook, fileName = '') {
  return workbook.SheetNames.map((name) => parseTimetableSheet(workbook.Sheets[name], name, fileName)).filter(
    (c) => c && Object.values(c.timetable).some((day) => day.some((s) => s.subject !== 'LUNCH'))
  )
}
