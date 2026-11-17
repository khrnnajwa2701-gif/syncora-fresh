import { prisma } from '../config/database.js';
import { settings } from '../config/settings.js';
import { getPermissionKeys, userInclude } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';
import { verifySessionToken } from '../utils/token.js';

export async function authenticate(req, res, next) {
  const token = req.cookies?.[settings.sessionCookieName];
  if (!token) {
    throw new AppError(401, 'Silakan login terlebih dahulu');
  }

  let payload;
  try {
    payload = verifySessionToken(token);
  } catch {
    throw new AppError(401, 'Sesi tidak valid, silakan login kembali');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.sub }, include: userInclude });
  if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tv) {
    throw new AppError(401, 'Sesi tidak valid, silakan login kembali');
  }

  req.user = user;
  next();
}

export async function hasPermission(user, key) {
  return (await getPermissionKeys(user)).includes(key);
}

export function requirePermission(...requiredKeys) {
  return async (req, res, next) => {
    const keys = await getPermissionKeys(req.user);
    if (!requiredKeys.every((key) => keys.includes(key))) {
      throw new AppError(403, 'Anda tidak memiliki izin untuk tindakan ini');
    }
    next();
  };
}
