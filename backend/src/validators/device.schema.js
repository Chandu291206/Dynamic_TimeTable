const { z } = require('zod');

// Expo push tokens look like ExponentPushToken[xxxxxxxx] or ExpoPushToken[xxxxxxxx].
const EXPO_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,200}\]$/;

const expoTokenSchema = z.string().trim().max(255).regex(EXPO_TOKEN_PATTERN, 'Token must be an Expo push token');

const registerDeviceSchema = z.object({
  token: expoTokenSchema,
  platform: z.enum(['android', 'ios']),
  classId: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
}).strict();

module.exports = { registerDeviceSchema, expoTokenSchema, EXPO_TOKEN_PATTERN };
