const { z } = require('zod');

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(100),
  password: z.string().min(1, 'Password is required').max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(200),
  newPassword: z.string().min(10, 'New password must be at least 10 characters').max(200),
});

module.exports = { loginSchema, changePasswordSchema };
