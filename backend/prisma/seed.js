import { prisma } from '../src/config/database.js';

const roles = [
  { name: 'OWNER', description: 'Akses penuh ke seluruh sistem' },
  { name: 'ADMIN', description: 'Akses panel sesuai permission dari Owner' },
  { name: 'BUYER', description: 'Pembeli, hanya mengakses toko dan data miliknya' },
];

const permissions = [
  'dashboard.read', 'user.read', 'user.manage', 'admin.manage',
  'product.read', 'product.create', 'product.update', 'product.delete', 'category.manage',
  'order.read', 'order.update', 'transaction.read',
  'deposit.read', 'deposit.approve', 'wallet.adjust', 'refund.process',
  'voucher.manage', 'review.manage', 'report.read', 'activity_log.read',
  'payment.settings', 'provider.settings', 'system.settings', 'permission.manage',
];

const adminPermissions = [
  'dashboard.read', 'user.read', 'product.read', 'product.create', 'product.update',
  'order.read', 'order.update', 'transaction.read', 'deposit.read',
  'review.manage', 'report.read',
];

try {
  await prisma.$transaction(async (tx) => {
    for (const role of roles) {
      await tx.role.upsert({ where: { name: role.name }, update: {}, create: role });
    }

    for (const key of permissions) {
      await tx.permission.upsert({ where: { key }, update: {}, create: { key } });
    }

    await tx.provider.upsert({
      where: { code: 'DIGIFLAZZ' },
      update: {},
      create: { code: 'DIGIFLAZZ', name: 'Digiflazz' },
    });

    const owner = await tx.role.findUniqueOrThrow({ where: { name: 'OWNER' } });
    const admin = await tx.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
    const allPermissions = await tx.permission.findMany({ where: { key: { in: permissions } } });

    await tx.rolePermission.createMany({
      data: allPermissions.map((permission) => ({ roleId: owner.id, permissionId: permission.id })),
      skipDuplicates: true,
    });

    await tx.rolePermission.createMany({
      data: allPermissions
        .filter((permission) => adminPermissions.includes(permission.key))
        .map((permission) => ({ roleId: admin.id, permissionId: permission.id })),
      skipDuplicates: true,
    });
  });

  const result = await prisma.role.findMany({
    orderBy: { id: 'asc' },
    select: { name: true, _count: { select: { permissions: true } } },
  });

  console.log('Seed selesai');
  console.log('Total permission:', await prisma.permission.count());
  console.table(result.map((role) => ({ role: role.name, permission: role._count.permissions })));
} finally {
  await prisma.$disconnect();
}


