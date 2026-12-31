function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 10,
  message = 'Too many login attempts. Please try again later.',
  statusCode = 429,
  skipSuccessfulRequests = false,
  keyGenerator = (req) => {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  },
} = {}) {
  const hits = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of hits.entries()) {
      if (now > record.resetTime) {
        hits.delete(key);
      }
    }
  }, 5 * 60 * 1000);
  if (cleanupTimer.unref) cleanupTimer.unref();

  const middleware = (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();
    let record = hits.get(key);

    if (!record || now > record.resetTime) {
      record = { count: 0, resetTime: now + windowMs };
      hits.set(key, record);
    }

    const resetSeconds = Math.ceil((record.resetTime - now) / 1000);

    if (skipSuccessfulRequests) {
      const remaining = Math.max(0, max - record.count);
      res.setHeader('RateLimit-Limit', max);
      res.setHeader('RateLimit-Remaining', remaining);
      res.setHeader('RateLimit-Reset', resetSeconds);

      if (record.count >= max) {
        res.setHeader('Retry-After', resetSeconds);
        return res.status(statusCode).json({
          success: false,
          error: {
            code: 'TOO_MANY_REQUESTS',
            message: typeof message === 'function' ? message(resetSeconds) : message,
          },
        });
      }

      if (typeof res.on === 'function') {
        res.on('finish', () => {
          if (res.statusCode >= 400) {
            record.count += 1;
          }
        });
      }
      return next();
    }

    record.count += 1;
    const remaining = Math.max(0, max - record.count);

    res.setHeader('RateLimit-Limit', max);
    res.setHeader('RateLimit-Remaining', remaining);
    res.setHeader('RateLimit-Reset', resetSeconds);

    if (record.count > max) {
      res.setHeader('Retry-After', resetSeconds);
      return res.status(statusCode).json({
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: typeof message === 'function' ? message(resetSeconds) : message,
        },
      });
    }

    return next();
  };

  middleware.reset = () => hits.clear();
  middleware.getRecord = (key) => hits.get(key);

  return middleware;
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const username = String(req.body?.username || '').trim().toLowerCase();
    return `${ip}:${username}`;
  },
  message: (seconds) => `Too many login attempts. Please try again in ${Math.ceil(seconds / 60)} minute(s).`,
});

const authIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => req.ip || req.socket?.remoteAddress || 'unknown',
  message: (seconds) => `Too many login attempts from this network. Please try again in ${Math.ceil(seconds / 60)} minute(s).`,
});

module.exports = { createRateLimiter, authLimiter, authIpLimiter };
