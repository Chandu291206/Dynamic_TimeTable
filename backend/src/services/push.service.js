/**
 * Push notifications for the mobile app via the Expo Push Service (expo-server-sdk).
 *
 * Every public function is fire-and-forget: callers never await delivery and a failure here can never
 * break the request that triggered it. Tokens Expo reports as invalid (DeviceNotRegistered) are deleted,
 * both from immediate send tickets and from delayed receipts.
 */
const { Expo } = require('expo-server-sdk');
const prisma = require('../config/database');
const logger = require('../utils/logger');

const RECEIPT_DELAY_MS = 15 * 60 * 1000; // Expo recommends checking receipts ~15 minutes after sending.

let expoClient = new Expo({ accessToken: process.env.EXPO_ACCESS_TOKEN || undefined });
let receiptDelayMs = RECEIPT_DELAY_MS;

/** Test hook: swap the Expo client (and receipt delay). */
function __setExpoClient(client, { receiptDelay } = {}) {
  expoClient = client;
  if (receiptDelay !== undefined) receiptDelayMs = receiptDelay;
}

function isEnabled() {
  return process.env.PUSH_NOTIFICATIONS_DISABLED !== 'true';
}

async function removeTokens(tokens) {
  if (!tokens.length) return;
  try {
    await prisma.deviceToken.deleteMany({ where: { token: { in: tokens } } });
    logger.info('Removed invalid push tokens', { count: tokens.length });
  } catch (err) {
    logger.warn('Failed to remove invalid push tokens', { error: err.message });
  }
}

async function checkReceipts(ticketTokenPairs) {
  const ids = ticketTokenPairs.map((p) => p.id);
  const invalid = [];
  for (const chunk of expoClient.chunkPushNotificationReceiptIds(ids)) {
    try {
      const receipts = await expoClient.getPushNotificationReceiptsAsync(chunk);
      for (const [id, receipt] of Object.entries(receipts)) {
        if (receipt.status === 'error' && receipt.details?.error === 'DeviceNotRegistered') {
          const pair = ticketTokenPairs.find((p) => p.id === id);
          if (pair) invalid.push(pair.token);
        }
      }
    } catch (err) {
      logger.warn('Push receipt check failed', { error: err.message });
    }
  }
  await removeTokens(invalid);
}

/** Send one message to many tokens. Resolves to { sent, invalidRemoved }. Never throws. */
async function sendToTokens(tokens, { title, body, data = {} }) {
  const valid = [...new Set(tokens)].filter((t) => Expo.isExpoPushToken(t));
  const malformed = tokens.filter((t) => !Expo.isExpoPushToken(t));
  await removeTokens(malformed);
  if (valid.length === 0) return { sent: 0, invalidRemoved: malformed.length };

  const messages = valid.map((to) => ({ to, title, body, data, sound: 'default', channelId: 'timetable-updates', priority: 'high' }));
  const invalid = [];
  const pending = [];
  for (const chunk of expoClient.chunkPushNotifications(messages)) {
    try {
      const tickets = await expoClient.sendPushNotificationsAsync(chunk);
      tickets.forEach((ticket, i) => {
        const token = chunk[i].to;
        if (ticket.status === 'error') {
          if (ticket.details?.error === 'DeviceNotRegistered') invalid.push(token);
          else logger.warn('Push ticket error', { error: ticket.message });
        } else if (ticket.id) {
          pending.push({ id: ticket.id, token });
        }
      });
    } catch (err) {
      logger.warn('Push send failed', { error: err.message });
    }
  }
  await removeTokens(invalid);
  if (pending.length > 0) {
    const timer = setTimeout(() => checkReceipts(pending).catch(() => {}), receiptDelayMs);
    if (timer.unref) timer.unref();
  }
  return { sent: valid.length - invalid.length, invalidRemoved: invalid.length + malformed.length };
}

/** Tokens for devices subscribed to any of the classes or linked to any of the faculty. */
async function tokensFor({ classIds = [], facultyIds = [] }) {
  const or = [];
  const cls = classIds.filter(Boolean);
  const fac = facultyIds.filter(Boolean);
  if (cls.length) or.push({ classId: { in: cls } });
  if (fac.length) or.push({ facultyId: { in: fac } });
  if (!or.length) return [];
  const rows = await prisma.deviceToken.findMany({ where: { OR: or }, select: { token: true } });
  return rows.map((r) => r.token);
}

function fireAndForget(task, label) {
  if (!isEnabled()) return Promise.resolve(null);
  return new Promise((resolve) => {
    setImmediate(() => {
      Promise.resolve()
        .then(task)
        .then(resolve)
        .catch((err) => {
          logger.warn(`Push notification (${label}) failed`, { error: err.message });
          resolve(null);
        });
    });
  });
}

function classLabel(c) {
  return c ? `Y${c.year} - ${c.branch} - ${c.section}` : 'your class';
}

/**
 * CR created/deleted an override → devices for that class + affected faculty
 * (override's faculty, Batch B faculty, and the faculty of the recurring slots it replaces).
 * Returns a promise for tests; production callers ignore it.
 */
function notifyOverrideChange(override, action, { classRoom } = {}) {
  return fireAndForget(async () => {
    const day = override.date.getUTCDay() === 0 ? 6 : override.date.getUTCDay() - 1;
    const replaced = await prisma.timetableSlot.findMany({
      where: { classId: override.classId, day, startTime: { lt: override.endTime }, endTime: { gt: override.startTime } },
      select: { facultyId: true, batchBFacultyId: true },
    });
    const facultyIds = [override.facultyId, override.batchBFacultyId, ...replaced.flatMap((s) => [s.facultyId, s.batchBFacultyId])];
    const tokens = await tokensFor({ classIds: [override.classId], facultyIds });
    const dateStr = override.date.toISOString().slice(0, 10);
    const subject = override.subject?.name || 'Self study';
    const label = classLabel(classRoom || override.class);
    const title = action === 'deleted' ? 'Timetable change withdrawn' : 'Timetable change';
    const body =
      action === 'deleted'
        ? `${label}: override on ${dateStr} (${override.startTime}–${override.endTime}) was removed. The regular slot applies.`
        : `${label}: ${dateStr} ${override.startTime}–${override.endTime} is now ${subject}${override.faculty?.name ? ` with ${override.faculty.name}` : ''}.`;
    return sendToTokens(tokens, {
      title,
      body,
      data: { type: `override_${action}`, classId: override.classId, date: dateStr, url: `griettimetable://timetable/${override.classId}?date=${dateStr}` },
    });
  }, `override_${action}`);
}

/** Admin published a draft → devices subscribed to that class. */
function notifyTimetablePublished(classRoom) {
  return fireAndForget(async () => {
    const tokens = await tokensFor({ classIds: [classRoom.id] });
    return sendToTokens(tokens, {
      title: 'New timetable published',
      body: `The timetable for ${classLabel(classRoom)} has been updated.`,
      data: { type: 'timetable_published', classId: classRoom.id, url: `griettimetable://timetable/${classRoom.id}?view=week` },
    });
  }, 'timetable_published');
}

module.exports = { notifyOverrideChange, notifyTimetablePublished, sendToTokens, tokensFor, __setExpoClient };
