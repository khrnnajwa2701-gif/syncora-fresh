import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

export function createNotification(client, userId, title, message) {
  return (client ?? prisma).notification.create({ data: { userId, title, message } });
}

export async function listNotifications(userId, { page, limit }) {
  const where = { userId };
  const [notifications, total, unread] = await Promise.all([
    prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { notifications, unread, pagination: { page, limit, total } };
}

export async function markRead(userId, id) {
  const result = await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: new Date() },
  });
  if (result.count === 0 && !(await prisma.notification.findFirst({ where: { id, userId } }))) {
    throw new AppError(404, 'Notifikasi tidak ditemukan');
  }
}

export async function markAllRead(userId) {
  await prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
}
