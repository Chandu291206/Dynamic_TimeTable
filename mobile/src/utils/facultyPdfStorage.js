/**
 * Port of frontend/src/utils/facultyPdfStorage.js.
 * The web stores downloaded faculty PDFs temporarily in IndexedDB; here they go to
 * `<documentDirectory>/faculty_pdfs/<facultyId>.pdf` via expo-file-system. Function names and the
 * processPdfQueue flow (download → store → extract text on server → send only scraped values → delete)
 * are unchanged.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { extractPdfText, proxyPdfUrl, updateFaculty } from '../api/admin.js';
import { getAuthToken } from '../api/client.js';

const DIR_NAME = 'faculty_pdfs';

function pdfDir() {
  const dir = new Directory(Paths.document, DIR_NAME);
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  return dir;
}

function pdfFile(facultyId) {
  return new File(pdfDir(), `${Number(facultyId)}.pdf`);
}

function metaFile(facultyId) {
  return new File(pdfDir(), `${Number(facultyId)}.json`);
}

/** Download a faculty PDF (through the authenticated backend proxy) straight to disk. */
export async function savePdfToBrowserStorage(facultyId, pdfUrl, metadata = {}) {
  const token = getAuthToken();
  const target = pdfFile(facultyId);
  if (target.exists) target.delete();
  const task = File.createDownloadTask(proxyPdfUrl(pdfUrl), target, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const file = await task.downloadAsync();
  if (!file) throw new Error('Failed to download PDF');
  const record = {
    facultyId: Number(facultyId),
    pdfUrl,
    byteLength: file.size ?? 0,
    name: metadata.name || '',
    staffId: metadata.staffId || '',
    department: metadata.department || '',
    storedAt: new Date().toISOString(),
    uri: file.uri,
  };
  const meta = metaFile(facultyId);
  meta.create({ overwrite: true });
  await meta.write(JSON.stringify(record));
  return record;
}

export async function getPdfFromBrowserStorage(facultyId) {
  try {
    const meta = metaFile(facultyId);
    if (!meta.exists) return null;
    return JSON.parse(await meta.text());
  } catch {
    return null;
  }
}

export async function listStoredBrowserPdfs() {
  try {
    const dir = pdfDir();
    const metas = dir.list().filter((entry) => entry instanceof File && entry.name.endsWith('.json'));
    const records = [];
    for (const m of metas) {
      try {
        records.push(JSON.parse(await m.text()));
      } catch {
        // skip unreadable
      }
    }
    return records;
  } catch {
    return [];
  }
}

export async function deletePdfFromBrowserStorage(facultyId) {
  for (const f of [pdfFile(facultyId), metaFile(facultyId)]) {
    try {
      if (f.exists) f.delete();
    } catch {
      // ignore
    }
  }
}

export async function clearAllStoredBrowserPdfs() {
  try {
    const dir = new Directory(Paths.document, DIR_NAME);
    if (dir.exists) dir.delete();
  } catch {
    // ignore
  }
}

/** Verbatim heuristics from the web. */
export function extractValuesFromPdfText(text = '') {
  const result = {};
  if (!text) return result;
  const qualMatch = text.match(/\b(Ph\.?D\.?|M\.?Tech\.?|M\.?E\.?|M\.?S\.?|M\.?Phil\.?|MCA|M\.?Sc\.?)\b/i);
  if (qualMatch) result.qualification = qualMatch[1].trim();
  const desigMatch = text.match(
    /\b(Professor\s*&\s*Principal|Professor\s*&\s*HOD|Professor\s*&\s*Head|Associate\s+Professor|Assistant\s+Professor|Professor)\b/i
  );
  if (desigMatch) result.designation = desigMatch[1].trim();
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) result.email = emailMatch[0].trim();
  return result;
}

export async function processPdfQueue(pdfQueue = [], onProgress) {
  if (!Array.isArray(pdfQueue) || pdfQueue.length === 0) {
    return { total: 0, savedInBrowser: 0, valuesSent: 0 };
  }
  let savedInBrowser = 0;
  let valuesSent = 0;

  for (let i = 0; i < pdfQueue.length; i++) {
    const item = pdfQueue[i];
    onProgress?.({ current: i + 1, total: pdfQueue.length, item, phase: 'downloading' });
    try {
      await savePdfToBrowserStorage(item.facultyId, item.pdfUrl, {
        name: item.name,
        staffId: item.staffId,
        department: item.department,
      });
      savedInBrowser += 1;

      const parseRes = await extractPdfText({ url: item.pdfUrl });
      const scrapedValues = extractValuesFromPdfText(parseRes?.data?.text || '');

      if (Object.keys(scrapedValues).length > 0) {
        const updatePayload = {};
        if (scrapedValues.qualification) updatePayload.qualification = scrapedValues.qualification;
        if (scrapedValues.designation) updatePayload.designation = scrapedValues.designation;
        if (scrapedValues.email) updatePayload.email = scrapedValues.email;
        await updateFaculty(item.facultyId, updatePayload);
        valuesSent += 1;
      }
      onProgress?.({ current: i + 1, total: pdfQueue.length, item, phase: 'completed', extracted: scrapedValues });
    } catch (err) {
      console.warn(`Error processing PDF for ${item.name} (${item.pdfUrl}):`, err.message);
      onProgress?.({ current: i + 1, total: pdfQueue.length, item, phase: 'failed', error: err.message });
    } finally {
      await deletePdfFromBrowserStorage(item.facultyId);
    }
  }
  return { total: pdfQueue.length, savedInBrowser, valuesSent };
}
