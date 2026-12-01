const router = require('express').Router();
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const authService = require('../services/auth.service');
const controller = require('../controllers/device.controller');
const { createRateLimiter } = require('../middleware/rateLimit');

const deviceLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: (seconds) => `Too many device registration requests. Please try again in ${Math.ceil(seconds / 60)} minute(s).`,
});

/** Attach req.user when a valid Bearer token is present; continue anonymously otherwise. */
async function optionalAuth(req, res, next) {
  const authorization = req.get('authorization');
  if (!authorization || !authorization.startsWith('Bearer ')) return next();
  try {
    const claims = jwt.verify(authorization.slice(7).trim(), jwtSecret, { algorithms: ['HS256'] });
    const userId = Number(claims.sub);
    if (Number.isInteger(userId) && userId > 0) {
      const user = await authService.getActiveUser(userId);
      if (user) req.user = user;
    }
  } catch {
    // Invalid/expired token: register anonymously (class subscription still works).
  }
  return next();
}

router.post('/register', deviceLimiter, optionalAuth, controller.register);
router.delete('/:token', deviceLimiter, controller.unregister);

module.exports = { router, deviceLimiter };
