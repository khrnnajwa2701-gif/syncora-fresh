import { prisma } from '../src/config/database.js';

const roles = [
  { name: 'OWNER', description: 'Akses penuh ke seluruh sistem' },
  { name: 'ADMIN', description: 'Akses panel sesuai permission dari Owner' },
  { name: 'BUYER', description: 'Pembeli, hanya mengakses toko dan data miliknya' },
];

// deposit.approve dan payment.settings sengaja terdaftar tetapi belum dipakai route mana pun
// (dicadangkan untuk fase berikutnya). Daftar itu dijaga oleh tests/permissions.test.js.
const permissions = [
  'dashboard.read', 'user.read', 'user.manage', 'admin.manage',
  'product.read', 'product.create', 'product.update', 'product.delete', 'category.manage',
  'order.read', 'order.update', 'transaction.read',
  'deposit.read', 'deposit.approve', 'wallet.adjust', 'refund.process',
  'voucher.manage', 'review.manage', 'report.read', 'cost.read', 'activity_log.read',
  'payment.settings', 'provider.settings', 'system.settings', 'permission.manage',
  'support.read', 'support.reply', 'support.assign', 'support.update_status',
  'support.internal_note', 'support.manage_categories',
  'faq.manage', 'content.manage', 'banner.manage', 'cost.read',
];

const adminPermissions = [
  'dashboard.read', 'user.read', 'product.read', 'product.create', 'product.update',
  'order.read', 'order.update', 'transaction.read', 'deposit.read',
  'review.manage', 'report.read',
];

const supportCategories = [
  { name: 'Pembayaran', slug: 'pembayaran', requiresOrder: true },
  { name: 'Deposit dan saldo', slug: 'deposit-saldo' },
  { name: 'Pesanan', slug: 'pesanan', requiresOrder: true },
  { name: 'Top up produk', slug: 'top-up-produk', requiresOrder: true },
  { name: 'Akun', slug: 'akun' },
  { name: 'Refund', slug: 'refund', requiresOrder: true },
  { name: 'Produk', slug: 'produk' },
  { name: 'Kendala teknis', slug: 'kendala-teknis' },
  { name: 'Lainnya', slug: 'lainnya' },
];

// Nilai awal saja. Seed tidak menimpa pengaturan yang sudah diubah Owner.
const supportSettings = [
  { key: 'support.ticket.enabled', value: true, description: 'Tiket bantuan aktif' },
  { key: 'support.whatsapp.enabled', value: false, description: 'Tombol WhatsApp resmi aktif' },
  { key: 'support.whatsapp.number', value: '', description: 'Nomor WhatsApp resmi, format 62...' },
  { key: 'support.whatsapp.display_name', value: 'Admin SYNCORA', description: 'Nama kontak support' },
  { key: 'support.whatsapp.welcome_message', value: 'Halo Admin SYNCORA, saya membutuhkan bantuan.', description: 'Pesan pembuka WhatsApp' },
  { key: 'support.operating_hours', value: '', description: 'Jam operasional support' },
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

    for (const [index, category] of supportCategories.entries()) {
      await tx.supportCategory.upsert({
        where: { slug: category.slug },
        update: {},
        create: { ...category, sortOrder: index + 1 },
      });
    }

    for (const setting of supportSettings) {
      await tx.systemSetting.upsert({
        where: { key: setting.key },
        update: {},
        create: { ...setting, isPublic: true },
      });
    }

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
  console.log('Kategori bantuan:', await prisma.supportCategory.count());
  console.table(result.map((role) => ({ role: role.name, permission: role._count.permissions })));
} finally {
  await prisma.$disconnect();
}