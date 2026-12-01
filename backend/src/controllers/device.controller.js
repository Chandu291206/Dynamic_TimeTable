/**
 * Mobile push-notification device registration (additive endpoints).
 *  POST   /api/devices/register   { token, platform, classId? }   (auth optional)
 *  DELETE /api/devices/:token
 * A public user registers with just a classId ("My class"). If a valid JWT is sent, the device is also
 * linked to that user (and their faculty profile, so faculty get notified about their own schedule).
 */
const prisma = require('../config/database');
const { registerDeviceSchema, expoTokenSchema } = require('../validators/device.schema');

async function register(req, res) {
  const parsed = registerDeviceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid device registration', fields: parsed.error.flatten().fieldErrors } });
  }
  const { token, platform, classId = null } = parsed.data;

  if (classId) {
    const classRoom = await prisma.classRoom.findUnique({ where: { id: classId }, select: { id: true } });
    if (!classRoom) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Class not found', fields: { classId: ['Choose an existing class'] } } });
    }
  }

  const userId = req.user?.id ?? null;
  const facultyId = req.user?.facultyId ?? null;
  const device = await prisma.deviceToken.upsert({
    where: { token },
    update: { platform, classId, userId, facultyId },
    create: { token, platform, classId, userId, facultyId },
  });

  return res.status(200).json({
    success: true,
    data: { id: device.id, platform: device.platform, classId: device.classId, linkedToUser: Boolean(device.userId), facultyId: device.facultyId },
  });
}

async function unregister(req, res) {
  const parsed = expoTokenSchema.safeParse(req.params.token);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Token must be an Expo push token' } });
  }
  await prisma.deviceToken.deleteMany({ where: { token: parsed.data } });
  return res.status(204).send();
}

module.exports = { register, unregister };
