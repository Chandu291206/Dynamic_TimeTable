const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { createRateLimiter } = require('../src/middleware/rateLimit');
const securityHeaders = require('../src/middleware/securityHeaders');
const { safeUser } = require('../src/services/auth.service');
const { createFacultySchema } = require('../src/validators/faculty.schema');
const { changePasswordSchema } = require('../src/validators/auth.schema');
const { createCRSchema } = require('../src/validators/cr-user.schema');
const { facultyPayload } = require('../src/services/timetable.service');
const { createCR } = require('../src/controllers/admin-cr.controller');

function createMockRes() {
  const headers = {};
  const listeners = {};
  const res = {
    statusCode: 200,
    body: null,
    headers,
    on(event, fn) {
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(fn);
      return this;
    },
    emitFinish() {
      for (const fn of listeners.finish || []) fn();
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
      return this;
    },
    set(name, value) {
      return this.setHeader(name, value);
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test('securityHeaders middleware sets expected OWASP headers', () => {
  const req = {};
  const res = createMockRes();
  let nextCalled = false;

  securityHeaders(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.equal(res.headers['x-xss-protection'], '0');
  assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.ok(res.headers['permissions-policy']);
});

test('rateLimiter permits allowed requests and blocks exceeding requests with 429', () => {
  const limiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 2,
    message: 'Rate limit exceeded for test',
  });

  const req = { headers: {}, socket: { remoteAddress: '192.168.1.100' } };

  // Request 1: Allowed
  const res1 = createMockRes();
  let next1Called = false;
  limiter(req, res1, () => { next1Called = true; });
  assert.equal(next1Called, true);
  assert.equal(res1.headers['ratelimit-remaining'], 1);

  // Request 2: Allowed
  const res2 = createMockRes();
  let next2Called = false;
  limiter(req, res2, () => { next2Called = true; });
  assert.equal(next2Called, true);
  assert.equal(res2.headers['ratelimit-remaining'], 0);

  // Request 3: Blocked (429)
  const res3 = createMockRes();
  let next3Called = false;
  limiter(req, res3, () => { next3Called = true; });
  assert.equal(next3Called, false);
  assert.equal(res3.statusCode, 429);
  assert.equal(res3.body.success, false);
  assert.equal(res3.body.error.code, 'TOO_MANY_REQUESTS');
  assert.equal(res3.body.error.message, 'Rate limit exceeded for test');
  assert.ok(res3.headers['retry-after']);
});

test('safeUser completely excludes passwordHash and sensitive fields', () => {
  const sensitiveUser = {
    id: 42,
    username: 'cr_test',
    passwordHash: '$2b$12$eX4mPL3H4shVaLu3Th4tSh0uldN3v3rB3ExP0s3D',
    role: 'CR',
    classId: 7,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const sanitized = safeUser(sensitiveUser);
  assert.equal(sanitized.id, 42);
  assert.equal(sanitized.username, 'cr_test');
  assert.equal(sanitized.role, 'CR');
  assert.equal(sanitized.classId, 7);
  assert.equal(sanitized.passwordHash, undefined);
  assert.equal('passwordHash' in sanitized, false);
});

test('faculty schema validates safe HTTP/HTTPS URLs and rejects unsafe protocols', () => {
  // Valid HTTPS URL
  const validResult = createFacultySchema.safeParse({
    name: 'Dr. John Doe',
    imageSourceUrl: 'https://www.griet.ac.in/images/staff/101.jpg',
  });
  assert.equal(validResult.success, true);
  assert.equal(validResult.data.imageSourceUrl, 'https://www.griet.ac.in/images/staff/101.jpg');

  // Empty string URL converts to null
  const emptyResult = createFacultySchema.safeParse({
    name: 'Dr. Jane Doe',
    imageSourceUrl: '',
  });
  assert.equal(emptyResult.success, true);
  assert.equal(emptyResult.data.imageSourceUrl, null);

  // XSS javascript: URL is rejected
  const xssResult = createFacultySchema.safeParse({
    name: 'Malicious Faculty',
    imageSourceUrl: 'javascript:alert(1)',
  });
  assert.equal(xssResult.success, false);

  // Non-GRIET image URL is rejected by allowlist
  const externalResult = createFacultySchema.safeParse({
    name: 'External Image Faculty',
    imageSourceUrl: 'https://evil.example.com/avatar.jpg',
  });
  assert.equal(externalResult.success, false);

  // file: protocol URL is rejected
  const fileResult = createFacultySchema.safeParse({
    name: 'Local File Faculty',
    imageSourceUrl: 'file:///etc/passwd',
  });
  assert.equal(fileResult.success, false);
});

test('rateLimiter with skipSuccessfulRequests counts failures only', () => {
  const limiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 2,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => `${req.ip}:${req.body?.username || ''}`,
  });

  const req = { ip: '10.0.0.1', body: { username: 'alice' } };

  // Two successful requests should not exhaust limit
  for (let i = 0; i < 2; i++) {
    const res = createMockRes();
    let nextCalled = false;
    limiter(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    res.statusCode = 200;
    res.emitFinish();
  }

  // Two failed requests should exhaust limit
  for (let i = 0; i < 2; i++) {
    const res = createMockRes();
    let nextCalled = false;
    limiter(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    res.statusCode = 401;
    res.emitFinish();
  }

  // Next attempt for same user+IP is blocked
  const blockedRes = createMockRes();
  let blockedNext = false;
  limiter(req, blockedRes, () => { blockedNext = true; });
  assert.equal(blockedNext, false);
  assert.equal(blockedRes.statusCode, 429);

  // Different username from same IP is not blocked by user+IP limiter
  const otherUserRes = createMockRes();
  let otherNext = false;
  limiter({ ip: '10.0.0.1', body: { username: 'bob' } }, otherUserRes, () => { otherNext = true; });
  assert.equal(otherNext, true);
});

test('S5: password validators require at least 10 characters', () => {
  assert.equal(changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'short' }).success, false);
  assert.equal(changePasswordSchema.safeParse({ currentPassword: 'old', newPassword: 'longenough10' }).success, true);
  assert.equal(createCRSchema.safeParse({ username: 'cr_new', password: 'short', role: 'CR', classId: 1 }).success, false);
  assert.equal(createCRSchema.safeParse({ username: 'cr_new', password: 'longenough10', role: 'CR', classId: 1 }).success, true);
});

test('S6: facultyPayload excludes email and staffId from public responses', () => {
  const payload = facultyPayload({
    id: 12,
    name: 'Dr. Test',
    staffId: '1818',
    email: 'secret@griet.ac.in',
    designation: 'Professor',
    department: 'CSE',
    qualification: 'Ph.D',
    profileSourceUrl: 'https://www.griet.ac.in/p.html',
    imageSourceUrl: 'https://www.griet.ac.in/i.jpg',
  });

  assert.equal(payload.id, 12);
  assert.equal(payload.name, 'Dr. Test');
  assert.equal('email' in payload, false);
  assert.equal('staffId' in payload, false);
});

test('S8: HOD cannot create another HOD account (403)', async () => {
  const req = {
    user: { id: 9, role: 'HOD' },
    body: { username: 'hod_new', password: 'longenough10', role: 'HOD' },
  };
  const res = createMockRes();
  await createCR(req, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error.code, 'FORBIDDEN');
});
