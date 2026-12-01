/**
 * Mobile push notifications: device registration endpoints and notification triggers.
 * expo-server-sdk is mocked through push.service's injectable client — no network calls to Expo.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');
const prisma = require('../src/config/database');
const push = require('../src/services/push.service');
const { deviceLimiter } = require('../src/routes/device.routes');

let server;
let baseUrl;
let crToken;
let crClassId;
let adminToken;

const TOKEN_A = `ExponentPushToken[testA${Date.now()}]`;
const TOKEN_B = `ExponentPushToken[testB${Date.now()}]`;
const TOKEN_DEAD = `ExponentPushToken[testDead${Date.now()}]`;

/** Fake Expo client recording every message; tokens in `dead` get DeviceNotRegistered tickets. */
function createFakeExpo() {
  const fake = {
    sent: [],
    dead: new Set(),
    waiters: [],
    chunkPushNotifications: (messages) => [messages],
    chunkPushNotificationReceiptIds: (ids) => [ids],
    async sendPushNotificationsAsync(chunk) {
      fake.sent.push(...chunk);
      const tickets = chunk.map((m, i) =>
        fake.dead.has(m.to) ? { status: 'error', message: 'not registered', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: `ticket-${fake.sent.length}-${i}` }
      );
      fake.waiters.splice(0).forEach((resolve) => resolve());
      return tickets;
    },
    async getPushNotificationReceiptsAsync() {
      return {};
    },
    nextSend(timeoutMs = 4000) {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('No push sent within timeout')), timeoutMs);
        fake.waiters.push(() => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
  return fake;
}

let fakeExpo;

async function jsonFetch(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body && typeof options.body === 'object') {
    headers['content-type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
  return { status: response.status, body };
}

function nextWeekdayIso(jsDay) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() !== jsDay) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  const cr = await jsonFetch('/auth/login', { method: 'POST', body: { username: process.env.CR_INITIAL_USERNAME || 'cr1', password: process.env.CR_INITIAL_PASSWORD || 'crpass' } });
  if (cr.status === 200) {
    crToken = cr.body.data.token;
    crClassId = cr.body.data.user.classId;
  }
  const admin = await jsonFetch('/auth/login', { method: 'POST', body: { username: process.env.ADMIN_USERNAME || 'admin', password: process.env.ADMIN_PASSWORD || 'adminpass' } });
  if (admin.status === 200) adminToken = admin.body.data.token;
});

beforeEach(() => {
  deviceLimiter.reset();
  fakeExpo = createFakeExpo();
  push.__setExpoClient(fakeExpo, { receiptDelay: 60 * 60 * 1000 });
});

after(async () => {
  await prisma.deviceToken.deleteMany({ where: { token: { in: [TOKEN_A, TOKEN_B, TOKEN_DEAD] } } }).catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
});

test('POST /devices/register: public user subscribes with just a classId', async (t) => {
  if (!crToken || !adminToken) return t.skip('seeded CR/admin accounts unavailable');
  const res = await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'android', classId: crClassId } });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.classId, crClassId);
  assert.equal(res.body.data.linkedToUser, false);
  const row = await prisma.deviceToken.findUnique({ where: { token: TOKEN_A } });
  assert.equal(row.platform, 'android');
  assert.equal(row.userId, null);
});

test('POST /devices/register is idempotent (upsert by token) and can change the class', async () => {
  await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_B, platform: 'android', classId: crClassId } });
  const res = await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_B, platform: 'android', classId: null } });
  assert.equal(res.status, 200);
  assert.equal(await prisma.deviceToken.count({ where: { token: TOKEN_B } }), 1);
  assert.equal((await prisma.deviceToken.findUnique({ where: { token: TOKEN_B } })).classId, null);
});

test('POST /devices/register links the device to the signed-in user when a JWT is sent', async (t) => {
  if (!crToken || !adminToken) return t.skip('seeded CR/admin accounts unavailable');
  const res = await jsonFetch('/devices/register', {
    method: 'POST',
    headers: { authorization: `Bearer ${crToken}` },
    body: { token: TOKEN_B, platform: 'android', classId: crClassId },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.linkedToUser, true);
});

test('POST /devices/register with an invalid/expired JWT still registers anonymously', async () => {
  const res = await jsonFetch('/devices/register', { method: 'POST', headers: { authorization: 'Bearer not-a-jwt' }, body: { token: TOKEN_B, platform: 'ios' } });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.linkedToUser, false);
});

test('POST /devices/register validates token, platform, class and unknown fields', async () => {
  const badToken = await jsonFetch('/devices/register', { method: 'POST', body: { token: 'not-a-token', platform: 'android' } });
  assert.equal(badToken.status, 400);
  assert.equal(badToken.body.error.code, 'VALIDATION_ERROR');
  assert.ok(badToken.body.error.fields.token);

  const badPlatform = await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'windows' } });
  assert.equal(badPlatform.status, 400);

  const noClass = await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'android', classId: 99999999 } });
  assert.equal(noClass.status, 400);
  assert.equal(noClass.body.error.message, 'Class not found');

  const extra = await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'android', userId: 1 } });
  assert.equal(extra.status, 400, 'clients cannot pick their own userId');
});

test('Device endpoints are rate limited', async () => {
  let last;
  for (let i = 0; i < 31; i++) {
    last = await jsonFetch('/devices/register', { method: 'POST', body: { token: 'bad', platform: 'android' } });
  }
  assert.equal(last.status, 429);
  assert.equal(last.body.error.code, 'TOO_MANY_REQUESTS');
});

test('DELETE /devices/:token removes the registration; malformed tokens are rejected', async () => {
  await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_DEAD, platform: 'android' } });
  const res = await jsonFetch(`/devices/${encodeURIComponent(TOKEN_DEAD)}`, { method: 'DELETE' });
  assert.equal(res.status, 204);
  assert.equal(await prisma.deviceToken.count({ where: { token: TOKEN_DEAD } }), 0);
  const again = await jsonFetch(`/devices/${encodeURIComponent(TOKEN_DEAD)}`, { method: 'DELETE' });
  assert.equal(again.status, 204, 'idempotent');
  const bad = await jsonFetch('/devices/abc', { method: 'DELETE' });
  assert.equal(bad.status, 400);
});

test('CR override create/delete notifies the class devices (expo-server-sdk mocked)', async (t) => {
  if (!crToken || !adminToken) return t.skip('seeded CR/admin accounts unavailable');
  await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'android', classId: crClassId } });

  // Find a recurring slot for the CR class and target the next date with that weekday.
  const slot = await prisma.timetableSlot.findFirst({ where: { classId: crClassId, subject: { isBreak: false } }, orderBy: [{ day: 'asc' }, { startTime: 'asc' }] });
  assert.ok(slot, 'seeded class has slots');
  const date = nextWeekdayIso(slot.day === 6 ? 0 : slot.day + 1);
  await prisma.timetableOverride.deleteMany({ where: { classId: crClassId, date: new Date(`${date}T00:00:00.000Z`) } });

  const sent = fakeExpo.nextSend();
  const created = await jsonFetch('/cr/overrides', {
    method: 'POST',
    headers: { authorization: `Bearer ${crToken}` },
    body: { date, startTime: slot.startTime, endTime: slot.endTime, subjectId: null, facultyId: null },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  await sent;
  const msg = fakeExpo.sent.find((m) => m.to === TOKEN_A);
  assert.ok(msg, 'class device notified');
  assert.equal(msg.title, 'Timetable change');
  assert.match(msg.body, new RegExp(date));
  assert.equal(msg.data.type, 'override_created');
  assert.equal(msg.data.classId, crClassId);

  const sentDelete = fakeExpo.nextSend();
  const del = await jsonFetch(`/cr/overrides/${created.body.data.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${crToken}` } });
  assert.equal(del.status, 204);
  await sentDelete;
  assert.ok(fakeExpo.sent.some((m) => m.to === TOKEN_A && m.data.type === 'override_deleted'));
});

test('Override notifications reach the affected faculty devices too', async (t) => {
  if (!crToken || !adminToken) return t.skip('seeded CR/admin accounts unavailable');
  const slot = await prisma.timetableSlot.findFirst({ where: { classId: crClassId, facultyId: { not: null } }, orderBy: [{ day: 'asc' }, { startTime: 'asc' }] });
  if (!slot) return;
  await prisma.deviceToken.upsert({ where: { token: TOKEN_B }, update: { classId: null, facultyId: slot.facultyId, platform: 'android' }, create: { token: TOKEN_B, platform: 'android', facultyId: slot.facultyId } });
  const date = nextWeekdayIso(slot.day === 6 ? 0 : slot.day + 1);
  await prisma.timetableOverride.deleteMany({ where: { classId: crClassId, date: new Date(`${date}T00:00:00.000Z`) } });

  const sent = fakeExpo.nextSend();
  const created = await jsonFetch('/cr/overrides', {
    method: 'POST',
    headers: { authorization: `Bearer ${crToken}` },
    body: { date, startTime: slot.startTime, endTime: slot.endTime, subjectId: null, facultyId: null },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  await sent;
  assert.ok(fakeExpo.sent.some((m) => m.to === TOKEN_B), 'faculty whose slot was replaced is notified');
  await prisma.timetableOverride.delete({ where: { id: created.body.data.id } });
});

test('Tokens Expo reports as DeviceNotRegistered are removed', async () => {
  await prisma.deviceToken.upsert({ where: { token: TOKEN_DEAD }, update: { classId: crClassId }, create: { token: TOKEN_DEAD, platform: 'android', classId: crClassId } });
  fakeExpo.dead.add(TOKEN_DEAD);
  const result = await push.sendToTokens([TOKEN_DEAD], { title: 't', body: 'b' });
  assert.equal(result.invalidRemoved, 1);
  assert.equal(await prisma.deviceToken.count({ where: { token: TOKEN_DEAD } }), 0);
});

test('A failing Expo client never breaks the triggering request', async (t) => {
  if (!crToken || !adminToken) return t.skip('seeded CR/admin accounts unavailable');
  push.__setExpoClient({
    chunkPushNotifications: (m) => [m],
    chunkPushNotificationReceiptIds: (ids) => [ids],
    sendPushNotificationsAsync: async () => {
      throw new Error('Expo is down');
    },
    getPushNotificationReceiptsAsync: async () => ({}),
  });
  await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'android', classId: crClassId } });
  const slot = await prisma.timetableSlot.findFirst({ where: { classId: crClassId }, orderBy: [{ day: 'desc' }, { startTime: 'asc' }] });
  const date = nextWeekdayIso(slot.day === 6 ? 0 : slot.day + 1);
  await prisma.timetableOverride.deleteMany({ where: { classId: crClassId, date: new Date(`${date}T00:00:00.000Z`) } });
  const created = await jsonFetch('/cr/overrides', {
    method: 'POST',
    headers: { authorization: `Bearer ${crToken}` },
    body: { date, startTime: slot.startTime, endTime: slot.endTime },
  });
  assert.equal(created.status, 201);
  await new Promise((r) => setTimeout(r, 200));
  await prisma.timetableOverride.delete({ where: { id: created.body.data.id } });
});

test('Publishing a designer draft notifies devices subscribed to that class', async (t) => {
  if (!crToken || !adminToken) return t.skip('seeded CR/admin accounts unavailable');
  await jsonFetch('/devices/register', { method: 'POST', body: { token: TOKEN_A, platform: 'android', classId: crClassId } });
  const auth = { authorization: `Bearer ${adminToken}` };
  let draftId;
  const createRes = await jsonFetch('/admin/designer/drafts', { method: 'POST', headers: auth, body: { classId: crClassId, startFrom: 'published' } });
  if (createRes.status === 201 || createRes.status === 200) {
    draftId = createRes.body.data.id;
  } else {
    const list = await jsonFetch('/admin/designer/drafts', { headers: auth });
    draftId = list.body.data.find((d) => d.classId === crClassId && d.status === 'OPEN')?.id;
  }
  assert.ok(draftId, 'draft available');

  const sent = fakeExpo.nextSend();
  const pub = await jsonFetch(`/admin/designer/drafts/${draftId}/publish`, { method: 'POST', headers: auth });
  assert.equal(pub.status, 200, JSON.stringify(pub.body));
  await sent;
  const msg = fakeExpo.sent.find((m) => m.to === TOKEN_A && m.data.type === 'timetable_published');
  assert.ok(msg);
  assert.equal(msg.title, 'New timetable published');
  assert.equal(msg.data.classId, crClassId);
});
