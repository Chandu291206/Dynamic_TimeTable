/**
 * Pure helpers for the timetable import modals (ported from admin/UploadTimetableModal.jsx and
 * admin/UploadExcelModal.jsx) so they can be unit-tested without UI.
 */
import * as XLSX from 'xlsx';
import { convertTimetableWorkbook } from '../shared/excelTimetableConverter';

const safeStr = (v, fallback = 'N/A') => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

/** Returns { preview, error } exactly as UploadTimetableModal.parseAndPreview computes them. */
export function parseTimetableJsonPreview(text) {
  if (!text || !text.trim()) return { preview: null, error: '' };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return { preview: null, error: `Invalid JSON syntax: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object') return { preview: null, error: 'The file does not contain a valid JSON object.' };

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return { preview: null, error: 'The selected JSON array is empty.' };
    const invalidIdx = parsed.findIndex((p) => !p || typeof p !== 'object' || !p.semester || !p.branch || !p.timetable || !p.working_hours);
    if (invalidIdx !== -1) {
      return {
        preview: null,
        error: `Entry #${invalidIdx + 1} in the array is missing required timetable fields ("semester", "branch", "working_hours", or "timetable").`,
      };
    }
    const totalCourses = parsed.reduce((acc, p) => acc + (Array.isArray(p.courses) ? p.courses.length : 0), 0);
    const totalPeriods = parsed.reduce((acc, p) => acc + (Array.isArray(p.working_hours?.periods) ? p.working_hours.periods.length : 0), 0);
    return {
      error: '',
      preview: {
        isBatch: true,
        batchCount: parsed.length,
        academicYear: safeStr(parsed[0].academic_year),
        semester: `Batch: ${parsed.length} Classes`,
        branch: parsed.map((p) => p.branch).join(', '),
        effectiveFrom: safeStr(parsed[0].effective_from),
        theoryRoom: `${parsed.length} class schedules combined`,
        totalDays: 6,
        totalCourses,
        totalPeriods,
      },
    };
  }

  if (!parsed.semester || !parsed.branch || !parsed.timetable || !parsed.working_hours) {
    return { preview: null, error: 'JSON must include "semester", "branch", "working_hours", and "timetable".' };
  }
  return {
    error: '',
    preview: {
      isBatch: false,
      academicYear: safeStr(parsed.academic_year),
      semester: safeStr(parsed.semester),
      branch: safeStr(parsed.branch),
      effectiveFrom: safeStr(parsed.effective_from),
      theoryRoom: safeStr(parsed.classroom?.theory),
      totalDays: parsed.timetable && typeof parsed.timetable === 'object' ? Object.keys(parsed.timetable).length : 0,
      totalCourses: Array.isArray(parsed.courses) ? parsed.courses.length : 0,
      totalPeriods: Array.isArray(parsed.working_hours?.periods) ? parsed.working_hours.periods.length : 0,
    },
  };
}

/** Excel (base64) → converted class objects, with the web's error messages. */
export function convertExcelBase64(base64) {
  const workbook = XLSX.read(base64, { type: 'base64' });
  if (!workbook || !workbook.SheetNames || workbook.SheetNames.length === 0) {
    return { classes: null, error: 'The selected Excel file contains no valid sheets.' };
  }
  const parsedClasses = convertTimetableWorkbook(workbook);
  if (!parsedClasses || parsedClasses.length === 0) {
    return {
      classes: null,
      error: 'Could not extract timetable data from the Excel sheets. Please verify the sheet headers match the institutional timetable format.',
    };
  }
  return { classes: parsedClasses, error: '' };
}

/**
 * Upload error formatting shared by both modals. Same "message — field: error" shape as the web, but
 * nested errors are flattened (the web prints "0: [object Object]" for batch uploads).
 */
function describeFieldErrors(fields) {
  if (!fields) return '';
  const fmt = (v) => (Array.isArray(v) ? v.map(fmt).join(', ') : v && typeof v === 'object' ? describeFieldErrors(v) : String(v));
  if (Array.isArray(fields)) {
    return fields
      .map((f) => (f && typeof f === 'object' && 'index' in f ? `Entry #${f.index + 1}: ${describeFieldErrors(f.errors)}` : fmt(f)))
      .join('; ');
  }
  return Object.entries(fields)
    .map(([k, v]) => `${k}: ${fmt(v)}`)
    .join('; ');
}

export function formatUploadError(err, fallback) {
  const fieldErrors = describeFieldErrors(err?.fields);
  return String(err?.message || fallback) + (fieldErrors ? ` — ${fieldErrors}` : '');
}
