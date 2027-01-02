/**
 * Shared identity normalization utilities.
 * Ensures consistent natural key formatting across scraper, forms, importer, and seed.
 */

function normalizeStaffId(staffId) {
  if (!staffId) return null;
  const clean = String(staffId).trim().toUpperCase().replace(/[\s\u00A0]+/g, '');
  if (!clean) return null;
  // If purely numeric, strip leading zeroes so "0486" and "486" match seamlessly
  if (/^\d+$/.test(clean)) {
    const num = parseInt(clean, 10);
    return Number.isFinite(num) ? String(num) : clean;
  }
  return clean;
}

function normalizeSubjectCode(code) {
  if (!code) return null;
  const clean = String(code).trim().toUpperCase().replace(/\s+/g, ' ');
  return clean || null;
}

// "2026-2027", "2026/27" and "2026 - 27" are all the same year: 2026-27
function normalizeAcademicYear(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(\d{4})\s*[-/\u2013]\s*(\d{2}|\d{4})$/);
  return match ? `${match[1]}-${match[2].slice(-2)}` : text.toUpperCase();
}

// Every spelling that may already be stored, so existing rows still match
function academicYearVariants(value) {
  const year = normalizeAcademicYear(value);
  const match = year.match(/^(\d{4})-(\d{2})$/);
  if (!match) return [...new Set([year, String(value || '').trim()])];
  const [, start, end] = match;
  const long = `${start.slice(0, 2)}${end}`;
  const ends = [end, long];
  const joins = ['-', '/', '\u2013', ' - '];
  return ends.flatMap((e) => joins.map((j) => `${start}${j}${e}`));
}

// Keeps only the newest academic year of each year/branch/section
function latestClasses(classes = []) {
  const latest = new Map();
  for (const c of classes) {
    const key = `${c.year}|${c.branch}|${c.section}`;
    const current = latest.get(key);
    if (!current || normalizeAcademicYear(c.academicYear) > normalizeAcademicYear(current.academicYear)) {
      latest.set(key, c);
    }
  }
  return [...latest.values()];
}

function normalizeClassTuple({ year, branch, section, academicYear }) {
  return {
    year: parseInt(year, 10),
    branch: (branch || '').trim().toUpperCase(),
    section: (section || '').trim().toUpperCase(),
    academicYear: normalizeAcademicYear(academicYear || '2026-27'),
  };
}

function normalizeSemesterTerm(value) {
  const text = String(value || '').trim();
  if (!text) return null;

  if (/\b(?:ii|2nd|2)\s*sem(?:ester)?\b/i.test(text) || /\bsem(?:ester)?\s*[-:]?\s*(?:ii|2nd|2)\b/i.test(text) || /\beven\b/i.test(text)) {
    return 'II';
  }
  if (/\b(?:i|1st|1)\s*sem(?:ester)?\b/i.test(text) || /\bsem(?:ester)?\s*[-:]?\s*(?:i|1st|1)\b/i.test(text) || /\bodd\b/i.test(text)) {
    return 'I';
  }

  const pair = text.match(/^\s*(?:iv|iii|ii|i|[1-4])\s*[-–/]\s*(ii|i|2|1)\s*$/i);
  if (pair) {
    return /^(?:ii|2)$/i.test(pair[1]) ? 'II' : 'I';
  }
  if (/^(?:ii|2)$/i.test(text)) return 'II';
  if (/^(?:i|1)$/i.test(text)) return 'I';

  return null;
}

function sameSemester(semA, semB) {
  const termA = normalizeSemesterTerm(semA);
  const termB = normalizeSemesterTerm(semB);
  if (!termA || !termB) return true;
  return termA === termB;
}

module.exports = {
  normalizeStaffId,
  normalizeSubjectCode,
  normalizeClassTuple,
  normalizeAcademicYear,
  academicYearVariants,
  latestClasses,
  normalizeSemesterTerm,
  sameSemester,
};
