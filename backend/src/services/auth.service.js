import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export const userInclude = {
  role: true,
  userPermissions: { include: { permission: true } },
};

const dummyHash = await hashPassword('password-palsu-untuk-menyamakan-waktu');

export async function getPermissionKeys(user) {
  if (user.role.name === 'OWNER') {
    const permissions = await prisma.permission.findMany({ orderBy: { key: 'asc' } });
    return permissions.map((permission) => permission.key);
  }
  if (user.role.name === 'ADMIN') {
    return user.userPermissions.map((item) => item.permission.key).sort();
  }
  return [];
}

// Owner selalu boleh melihat harga modal. Admin hanya jika diberi izin cost.read.
export async function canReadCost(user) {
  if (user.role.name === 'OWNER') return true;
  return (await getPermissionKeys(user)).includes('cost.read');
}

export async function toSafeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    phone: user.phone,
    role: user.role.name,
    permissions: await getPermissionKeys(user),
  };
}

export async function registerBuyer({ username, email, password, phone }) {
  const passwordHash = await hashPassword(password);
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'BUYER' } });

  try {
    return await prisma.user.create({
      data: { username, email, phone, passwordHash, roleId: role.id, wallet: { create: {} } },
      include: userInclude,
    });
  } catch (error) {
    if (error.code === 'P2002') {
      throw new AppError(409, 'Username atau email sudah dipakai');
    }
    throw error;
  }
}

export async function login({ email, password }) {
  const where = email.includes('@') ? { email } : { username: email };
  const user = await prisma.user.findUnique({ where, include: userInclude });
  const passwordValid = await verifyPassword(user?.passwordHash ?? dummyHash, password);

  if (!user || !passwordValid) {
    throw new AppError(401, 'Email atau password salah');
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError(403, 'Akun dinonaktifkan');
  }
  return user;
}

export async function logout(userId) {
  await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
  });
}

export async function updateProfile(userId, { phone }) {
  return prisma.user.update({ where: { id: userId }, data: { phone }, include: userInclude });
}

export async function changePassword(user, { currentPassword, newPassword }) {
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new AppError(400, 'Password saat ini salah');
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, 'Password baru harus berbeda');
  }
  return prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), tokenVersion: { increment: 1 } },
    include: userInclude,
  });
}
