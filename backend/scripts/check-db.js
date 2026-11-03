import { prisma } from '../src/config/database.js';

try {
  const [roles, permissions, users] = await Promise.all([
    prisma.role.count(),
    prisma.permission.count(),
    prisma.user.count(),
  ]);

  console.log('Koneksi database berhasil');
  console.log({ roles, permissions, users });
} finally {
  await prisma.$disconnect();
}
