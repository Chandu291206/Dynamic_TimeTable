const jwt = require('jsonwebtoken');
const prisma = require('../config/database');
const { jwtSecret, jwtExpiresIn } = require('../config/env');
const { hashPassword, verifyPassword } = require('../utils/password');

function safeUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    classId: user.classId,
    facultyId: user.facultyId || null,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

function createToken(user) {
  return jwt.sign(
    {
      role: user.role,
      classId: user.classId,
      facultyId: user.facultyId || null,
      tokenVersion: user.tokenVersion ?? 0,
    },
    jwtSecret,
    {
      subject: String(user.id),
      expiresIn: jwtExpiresIn,
    },
  );
}

async function login(username, password) {
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) return null;
  return { token: createToken(user), user: safeUser(user) };
}

async function getActiveUser(id, tokenVersion) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || !user.isActive) return null;
  if (tokenVersion !== undefined && (user.tokenVersion ?? 0) !== tokenVersion) return null;
  if (tokenVersion === undefined && (user.tokenVersion ?? 0) > 0) return null;
  return safeUser(user);
}

async function changePassword(userId, currentPassword, newPassword) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) return { error: 'ACCOUNT_UNAVAILABLE' };

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) return { error: 'INVALID_PASSWORD' };

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      tokenVersion: { increment: 1 },
    },
  });

  return { token: createToken(updated), user: safeUser(updated) };
}

module.exports = { login, getActiveUser, changePassword, safeUser };
