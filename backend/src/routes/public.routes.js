const router = require('express').Router();
const controller = require('../controllers/public.controller');
const { createRateLimiter } = require('../middleware/rateLimit');

router.get('/classes', controller.getClasses);
router.get('/periods', controller.getPeriods);
const searchLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: 'Too many searches. Please try again in a minute.',
});

router.get('/search/availability', searchLimiter, controller.searchAvailability);
router.get('/timetable/:classId/weekly', controller.getWeeklyTimetable);
router.get('/timetable/:classId/ics', controller.getTimetableIcs);
router.get('/timetable/:classId/json', controller.getTimetableJson);
router.get('/timetable/:classId', controller.getTimetable);
router.get('/faculty-image-proxy', controller.proxyFacultyAvatar);
router.get('/faculty/:id/image', controller.getFacultyImage);

module.exports = router;
