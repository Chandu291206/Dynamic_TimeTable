const { z } = require('zod');
const { Prisma } = require('@prisma/client');
const prisma = require('../config/database');
const { classSchema } = require('../validators/class.schema');
const { classLabel } = require('../services/timetable.service');
const { recordLog } = require('../services/timetable-log.service');
const logger = require('../utils/logger');
const { normalizeAcademicYear, academicYearVariants } = require('../utils/identity');
const { todayAsIsoDate } = require('../utils/dates');

const idSchema = z.coerce.number().int().positive();

function normalizeClass(input) {
  return {
    year: input.year,
    branch: input.branch.replace(/\s+/g, ' ').toUpperCase(),
    section: input.section.replace(/\s+/g, ' ').toUpperCase(),
    academicYear: normalizeAcademicYear(input.academicYear || '2026-27'),
  };
}

// Matches a class stored under any spelling of the same academic year
function findSameClass({ academicYear, ...identity }) {
  return prisma.classRoom.findFirst({
    where: { ...identity, academicYear: { in: academicYearVariants(academicYear) } },
  });
}

function serialize(classRoom) {
  return { ...classRoom, label: classLabel(classRoom) };
}

function parseId(req, res) {
  const parsed = idSchema.safeParse(req.params.id);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Class ID must be a positive integer',
        fields: parsed.error.flatten().fieldErrors,
      },
    });
    return null;
  }
  return parsed.data;
}

async function list(req, res) {
  const classes = await prisma.classRoom.findMany({ orderBy: [{ year: 'asc' }, { branch: 'asc' }, { section: 'asc' }] });
  return res.json({ success: true, data: classes.map(serialize) });
}

async function create(req, res) {
  const parsed = classSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid class data', fields: parsed.error.flatten().fieldErrors } });
  const data = normalizeClass(parsed.data);
  if (await findSameClass(data)) {
    return res.status(409).json({ success: false, error: { code: 'CLASS_EXISTS', message: 'This class already exists for this academic year' } });
  }
  const classRoom = await prisma.classRoom.create({ data });
  logger.audit('CLASS_CREATED', { classId: classRoom.id, label: classLabel(classRoom), adminUserId: req.user.id });
  return res.status(201).json({ success: true, data: serialize(classRoom) });
}

async function update(req, res) {
  const id = parseId(req, res); if (!id) return undefined;
  const parsed = classSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid class data', fields: parsed.error.flatten().fieldErrors } });
  const data = normalizeClass(parsed.data);
  if (!(await prisma.classRoom.findUnique({ where: { id } }))) return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });
  const existing = await findSameClass(data);
  if (existing && existing.id !== id) return res.status(409).json({ success: false, error: { code: 'CLASS_EXISTS', message: 'This class already exists for this academic year' } });
  const classRoom = await prisma.classRoom.update({ where: { id }, data });
  logger.audit('CLASS_UPDATED', { classId: classRoom.id, label: classLabel(classRoom), adminUserId: req.user.id });
  return res.json({ success: true, data: serialize(classRoom) });
}

async function remove(req, res) {
  const id = parseId(req, res); if (!id) return undefined;
  const classRoom = await prisma.classRoom.findUnique({
    where: { id },
    include: { _count: { select: { slots: true, overrides: true, users: true } } },
  });
  if (!classRoom) return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });

  await prisma.$transaction([
    prisma.timetableOverride.deleteMany({ where: { classId: id } }),
    prisma.timetableSlot.deleteMany({ where: { classId: id } }),
    prisma.timetableDraftSlot.deleteMany({ where: { draft: { classId: id } } }),
    prisma.timetableDraft.deleteMany({ where: { classId: id } }),
    prisma.user.updateMany({ where: { classId: id }, data: { classId: null } }),
    prisma.classRoom.delete({ where: { id } }),
  ]);

  logger.audit('CLASS_DELETED', { classId: id, label: classLabel(classRoom), adminUserId: req.user.id });
  await recordLog({
    action: 'CLASS_DELETED',
    performedBy: req.user?.username || 'Administrator',
    year: classRoom.year,
    branch: classRoom.branch,
    section: classRoom.section,
    details: `Deleted class ${classLabel(classRoom)}`,
  });
  return res.status(204).send();
}

async function clearTimetable(req, res) {
  const id = parseId(req, res); if (!id) return undefined;
  const classRoom = await prisma.classRoom.findUnique({ where: { id } });
  if (!classRoom) return res.status(404).json({ success: false, error: { code: 'CLASS_NOT_FOUND', message: 'Class not found' } });

  const [deletedOverrides, deletedSlots] = await prisma.$transaction([
    prisma.timetableOverride.deleteMany({ where: { classId: id } }),
    prisma.timetableSlot.deleteMany({ where: { classId: id } }),
    prisma.classRoom.update({
      where: { id },
      data: { metadata: Prisma.DbNull, effectiveFrom: null },
    }),
  ]);

  logger.audit('TIMETABLE_CLEARED', {
    classId: id,
    label: classLabel(classRoom),
    clearedSlots: deletedSlots.count,
    clearedOverrides: deletedOverrides.count,
    adminUserId: req.user.id,
  });

  await recordLog({
    action: 'TIMETABLE_CLEARED',
    performedBy: req.user?.username || 'Administrator',
    year: classRoom.year,
    branch: classRoom.branch,
    section: classRoom.section,
    day: 'All Week',
    date: todayAsIsoDate(),
    details: `Cleared timetable for ${classLabel(classRoom)} (${deletedSlots.count} slots, ${deletedOverrides.count} overrides removed)`,
  });

  return res.json({
    success: true,
    message: `Timetable cleared for ${classLabel(classRoom)} (${deletedSlots.count} slots and ${deletedOverrides.count} overrides removed).`,
    data: {
      clearedSlots: deletedSlots.count,
      clearedOverrides: deletedOverrides.count,
    },
  });
}

async function uploadTimetable(req, res) {
  let payload = req.body;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_JSON', message: 'Payload must be valid JSON' },
      });
    }
  }

  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_PAYLOAD', message: 'Request body must be a JSON object or array' },
    });
  }

  const { validateTimetableJson, importWithin, findDuplicateClasses } = require('../services/timetable-json.service');
  const { acquireClashLock } = require('../services/clash.service');

  const isBatch = Array.isArray(payload);
  const items = isBatch ? payload : [payload];

  if (items.length === 0) {
    return res.status(400).json({
      success: false,
      error: { code: 'EMPTY_PAYLOAD', message: 'Payload contains no timetable entries' },
    });
  }

  // Validate all items
  const validatedItems = [];
  const errors = [];
  for (let i = 0; i < items.length; i++) {
    const validation = await validateTimetableJson(items[i]);
    if (!validation.success) {
      errors.push({ index: i, errors: validation.error.flatten().fieldErrors });
    } else {
      validatedItems.push(validation.data);
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: isBatch
          ? `Validation failed for ${errors.length} of ${items.length} timetable entries`
          : 'Invalid timetable JSON structure',
        fields: isBatch ? errors : errors[0]?.errors,
      },
    });
  }

  const duplicateClasses = findDuplicateClasses(validatedItems);
  if (duplicateClasses.length > 0) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'DUPLICATE_CLASS',
        message: `The same class appears more than once: ${duplicateClasses.join(', ')}`,
      },
    });
  }

  try {
    const results = await prisma.$transaction(
      async (tx) => {
        await acquireClashLock(tx);
        const batchResults = [];
        for (const validItem of validatedItems) {
          const { classRoom, importedSlotsCount } = await importWithin(tx, validItem);
          batchResults.push({
            classRoom,
            importedSlotsCount,
            effectiveFrom: validItem.effective_from,
          });
        }
        return batchResults;
      },
      { maxWait: 10000, timeout: 60000 },
    );

    for (const { classRoom, importedSlotsCount, effectiveFrom } of results) {
      logger.audit('TIMETABLE_IMPORTED', {
        classId: classRoom.id,
        label: classLabel(classRoom),
        slotsCount: importedSlotsCount,
        adminUserId: req.user.id,
      });

      await recordLog({
        action: 'TIMETABLE_UPLOAD',
        performedBy: req.user?.username || 'Administrator',
        year: classRoom.year,
        branch: classRoom.branch,
        section: classRoom.section,
        day: 'All Week',
        date: effectiveFrom || todayAsIsoDate(),
        details: `Uploaded & synchronized timetable (${importedSlotsCount} sessions scheduled) for ${classLabel(classRoom)}`,
      });
    }

    if (isBatch) {
      const totalSlots = results.reduce((acc, r) => acc + r.importedSlotsCount, 0);
      return res.status(200).json({
        success: true,
        message: `Successfully uploaded and synced ${results.length} timetables (${totalSlots} total sessions scheduled)`,
        data: results.map((r) => serialize(r.classRoom)),
      });
    }

    const { classRoom, importedSlotsCount } = results[0];
    return res.status(200).json({
      success: true,
      message: `Successfully uploaded and synced timetable for ${classLabel(classRoom)} (${importedSlotsCount} sessions scheduled)`,
      data: serialize(classRoom),
    });
  } catch (err) {
    if (err.name === 'ClashError' || err.code === 'CLASH_DETECTED') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'CLASH_DETECTED',
          message: err.message,
          clashes: err.clashes || [],
        },
      });
    }
    if (err.status === 400 || err.statusCode === 400) {
      return res.status(400).json({
        success: false,
        error: {
          code: err.code || 'VALIDATION_ERROR',
          message: err.message,
          ...(err.validationErrors ? { fields: err.validationErrors } : {}),
        },
      });
    }
    logger.error('Failed to import timetable', { error: err.message, stack: err.stack });
    return res.status(500).json({
      success: false,
      error: { code: 'IMPORT_FAILED', message: 'Failed to import timetable' },
    });
  }
}

async function previewUploadTimetable(req, res) {
  let payload = req.body;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return res.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Payload must be valid JSON' } });
    }
  }

  const items = Array.isArray(payload) ? payload : [payload];
  if (!payload || typeof payload !== 'object' || items.length === 0) {
    return res.status(400).json({ success: false, error: { code: 'EMPTY_PAYLOAD', message: 'Payload contains no timetable entries' } });
  }

  const { validateTimetableJson, previewImportTimetableJson } = require('../services/timetable-json.service');
  const validated = [];
  const errors = [];
  for (let i = 0; i < items.length; i++) {
    const v = await validateTimetableJson(items[i]);
    if (!v.success) errors.push({ index: i, errors: v.error.flatten().fieldErrors });
    else validated.push(v.data);
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid timetable JSON structure', fields: errors },
    });
  }

  const previews = await previewImportTimetableJson(validated, { db: prisma });

  return res.json({ success: true, data: { items: previews } });
}

module.exports = { list, create, update, remove, clearTimetable, uploadTimetable, previewUploadTimetable };
