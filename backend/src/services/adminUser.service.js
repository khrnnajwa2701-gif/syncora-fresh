import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { mapPrismaError } from '../utils/db.js';
import { hashPassword } from '../utils/password.js';
import { logActivity } from './activity.service.js';
import { getPermissionKeys, userInclude } from './auth.service.js';

const OWNER_ONLY = new Set(['admin.manage', 'permission.manage', 'payment.settings', 'provider.settings', 'system.settings']);

const userSelect = {
  id: true,
  username: true,
  email: true,
  phone: true,
  status: true,
  createdAt: true,
  role: { select: { name: true } },
  userPermissions: { select: { permission: { select: { key: true } } } },
};

function toUserResponse({ role, userPermissions, ...user }) {
  return { ...user, role: role.name, permissions: userPermissions.map((item) => item.permission.key).sort() };
}

async function resolvePermissions(keys) {
  const forbidden = keys.filter((key) => OWNER_ONLY.has(key));
  if (forbidden.length) throw new AppError(400, `Izin khusus Owner tidak bisa diberikan: ${forbidden.join(', ')}`);

  const unique = [...new Set(keys)];
  const permissions = await prisma.permission.findMany({ where: { key: { in: unique } } });
  if (permissions.length !== unique.length) throw new AppError(400, 'Ada izin yang tidak dikenal');
  return permissions;
}

export async function getDashboardStats() {
  const [buyers, activeProducts, orders, pendingOrders] = await Promise.all([
    prisma.user.count({ where: { role: { name: 'BUYER' } } }),
    prisma.product.count({ where: { isActive: true } }),
    prisma.order.count(),
    prisma.order.count({ where: { orderStatus: 'PENDING' } }),
  ]);
  return { buyers, activeProducts, orders, pendingOrders };
}

// Jumlah pekerjaan yang menunggu admin. Hanya dihitung untuk izin yang dimiliki pemanggil.
export async function getAdminBadges(permissionKeys) {
  const [orders, tickets, webhooks] = await Promise.all([
    permissionKeys.includes('order.read')
      ? prisma.order.count({ where: { items: { some: { fulfillmentStatus: 'MANUAL_REQUIRED' } } } })
      : null,
    permissionKeys.includes('support.read') ? prisma.supportTicket.count({ where: { status: 'OPEN' } }) : null,
    permissionKeys.includes('transaction.read')
      ? prisma.paymentWebhook.count({
          where: {
            status: { in: ['FAILED', 'REJECTED'] },
            receivedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
        })
      : null,
  ]);
  return {
    ...(orders === null ? {} : { orders }),
    ...(tickets === null ? {} : { tickets }),
    ...(webhooks === null ? {} : { webhooks }),
  };
}

export async function listUsers({ page, limit, q, role, status }) {
  const where = {
    ...(role ? { role: { name: role } } : {}),
    ...(status ? { status } : {}),
    ...(q
      ? { OR: [{ username: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] }
      : {}),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, select: userSelect, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.user.count({ where }),
  ]);
  return { users: users.map(toUserResponse), pagination: { page, limit, total } };
}

export async function listAssignablePermissions() {
  const permissions = await prisma.permission.findMany({ orderBy: { key: 'asc' } });
  return permissions.filter((permission) => !OWNER_ONLY.has(permission.key)).map((permission) => permission.key);
}

export async function createAdmin(req, { permissions: requested, password, ...data }) {
  const role = await prisma.role.findUniqueOrThrow({
    where: { name: 'ADMIN' },
    include: { permissions: { include: { permission: true } } },
  });
  const keys = requested ?? role.permissions.map((item) => item.permission.key);
  const permissions = await resolvePermissions(keys);
  const passwordHash = await hashPassword(password);

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          ...data,
          passwordHash,
          roleId: role.id,
          userPermissions: { create: permissions.map((permission) => ({ permissionId: permission.id })) },
        },
        select: userSelect,
      });
      await logActivity(tx, req, 'admin.create', { entityType: 'user', entityId: user.id, metadata: { permissions: keys } });
      return toUserResponse(user);
    });
  } catch (error) {
    throw mapPrismaError(error, { conflict: 'Username atau email sudah dipakai' });
  }
}

export async function updateUserStatus(req, id, status) {
  if (id === req.user.id) throw new AppError(400, 'Tidak bisa mengubah status akun sendiri');

  const target = await prisma.user.findUnique({ where: { id }, include: userInclude });
  if (!target) throw new AppError(404, 'User tidak ditemukan');
  if (target.role.name === 'OWNER') throw new AppError(403, 'Akun Owner tidak bisa diubah');
  if (target.role.name === 'ADMIN') {
    const actorKeys = await getPermissionKeys(req.user);
    if (!actorKeys.includes('admin.manage')) throw new AppError(403, 'Anda tidak memiliki izin untuk tindakan ini');
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.update({ where: { id }, data: { status }, select: userSelect });
    await logActivity(tx, req, 'user.status.update', { entityType: 'user', entityId: id, metadata: { status } });
    return toUserResponse(user);
  });
}

export async function updateAdminPermissions(req, id, keys) {
  const target = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  if (!target) throw new AppError(404, 'User tidak ditemukan');
  if (target.role.name !== 'ADMIN') throw new AppError(400, 'Izin hanya bisa diatur untuk akun Admin');
  const permissions = await resolvePermissions(keys);

  return prisma.$transaction(async (tx) => {
    await tx.userPermission.deleteMany({ where: { userId: id } });
    await tx.userPermission.createMany({
      data: permissions.map((permission) => ({ userId: id, permissionId: permission.id })),
    });
    await logActivity(tx, req, 'admin.permissions.update', { entityType: 'user', entityId: id, metadata: { permissions: keys } });
    return toUserResponse(await tx.user.findUniqueOrThrow({ where: { id }, select: userSelect }));
  });
}

export async function listActivityLogs({ page, limit }) {
  const [logs, total] = await Promise.all([
    prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { actor: { select: { username: true } } },
    }),
    prisma.activityLog.count(),
  ]);
  return { logs, pagination: { page, limit, total } };
}
