const authService = require('../services/auth.service');
const { loginSchema, changePasswordSchema } = require('../validators/auth.schema');
const logger = require('../utils/logger');

function setAuthCookie(res, token) {
  const isProduction = process.env.NODE_ENV === 'production';
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
}

async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Username and password are required', fields: parsed.error.flatten().fieldErrors } });
  }

  const session = await authService.login(parsed.data.username, parsed.data.password);
  if (!session) {
    const isCrPath = req.originalUrl?.includes('/cr/');
    const isAdminPath = req.originalUrl?.includes('/admin/');
    const failureEvent = isCrPath ? 'CR_LOGIN_FAILURE' : (isAdminPath ? 'ADMIN_LOGIN_FAILURE' : 'LOGIN_FAILURE');
    logger.audit(failureEvent, { username: parsed.data.username, path: req.originalUrl });
    return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid username or password' } });
  }

  const eventName = `${session.user.role}_LOGIN_SUCCESS`;
  logger.audit(eventName, { username: session.user.username, role: session.user.role, classId: session.user.classId, userId: session.user.id });

  setAuthCookie(res, session.token);

  // The token is still returned for the previous frontend, which sends it as a Bearer header
  return res.json({ success: true, data: { user: session.user, token: session.token } });
}

async function changePassword(req, res) {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid password change request', fields: parsed.error.flatten().fieldErrors },
    });
  }

  const result = await authService.changePassword(
    req.user.id,
    parsed.data.currentPassword,
    parsed.data.newPassword,
  );

  if (result.error === 'INVALID_PASSWORD') {
    // 400, not 401: the session is still valid
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' },
    });
  }
  if (result.error) {
    return res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Account is unavailable' },
    });
  }

  setAuthCookie(res, result.token);
  logger.audit('PASSWORD_CHANGED', { userId: req.user.id, username: req.user.username, role: req.user.role });
  return res.json({ success: true, data: { user: result.user, token: result.token } });
}

function logout(req, res) {
  const isProduction = process.env.NODE_ENV === 'production';
  res.clearCookie('token', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
  return res.json({ success: true, data: { message: 'Logged out.' } });
}

function me(req, res) {
  return res.json({ success: true, data: { user: req.user } });
}

module.exports = { login, logout, me, changePassword };
