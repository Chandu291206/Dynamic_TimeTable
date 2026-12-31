const router = require('express').Router();
const controller = require('../controllers/auth.controller');
const { authenticateJWT } = require('../middleware/auth');
const { authLimiter, authIpLimiter } = require('../middleware/rateLimit');

router.post('/login', authIpLimiter, authLimiter, controller.login);
router.post('/cr/login', authIpLimiter, authLimiter, controller.login);
router.post('/admin/login', authIpLimiter, authLimiter, controller.login);
router.post('/logout', controller.logout);
router.get('/me', authenticateJWT, controller.me);
router.post('/change-password', authenticateJWT, controller.changePassword);

module.exports = router;
