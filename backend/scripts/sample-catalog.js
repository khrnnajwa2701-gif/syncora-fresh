import { prisma } from '../src/config/database.js';

const PREFIX = 'contoh-';

const catalog = [
  {
    category: { name: '[Contoh] Game', slug: `${PREFIX}game`, sortOrder: 1 },
    products: [
      {
        name: '[Contoh] Mobile Legends',
        slug: `${PREFIX}mobile-legends`,
        description: 'Produk contoh untuk melihat tampilan. Harga bukan harga sungguhan.',
        inputFields: [
          { key: 'userId', label: 'User ID', required: true },
          { key: 'zoneId', label: 'Zone ID', required: true },
        ],
        variants: [
          { name: '86 Diamonds', costPrice: '20000', sellingPrice: '22000' },
          { name: '172 Diamonds', costPrice: '40000', sellingPrice: '43000' },
          { name: '257 Diamonds', costPrice: '60000', sellingPrice: '64000' },
        ],
      },
      {
        name: '[Contoh] Free Fire',
        slug: `${PREFIX}free-fire`,
        description: 'Produk contoh untuk melihat tampilan. Harga bukan harga sungguhan.',
        inputFields: [{ key: 'userId', label: 'User ID', required: true }],
        variants: [
          { name: '70 Diamonds', costPrice: '9000', sellingPrice: '10000' },
          { name: '140 Diamonds', costPrice: '18000', sellingPrice: '20000' },
        ],
      },
    ],
  },
  {
    category: { name: '[Contoh] Pulsa', slug: `${PREFIX}pulsa`, sortOrder: 2 },
    products: [
      {
        name: '[Contoh] Pulsa Reguler',
        slug: `${PREFIX}pulsa-reguler`,
        description: 'Produk contoh untuk melihat tampilan. Harga bukan harga sungguhan.',
        inputFields: [{ key: 'phone', label: 'Nomor HP', required: true }],
        variants: [
          { name: 'Pulsa 10.000', costPrice: '10500', sellingPrice: '11000' },
          { name: 'Pulsa 25.000', costPrice: '25200', sellingPrice: '26000' },
        ],
      },
    ],
  },
];

async function add() {
  for (const { category, products } of catalog) {
    const savedCategory = await prisma.category.upsert({
      where: { slug: category.slug },
      update: {},
      create: category,
    });
    for (const { variants, ...product } of products) {
      const exists = await prisma.product.findUnique({ where: { slug: product.slug } });
      if (exists) continue;
      await prisma.product.create({
        data: { ...product, categoryId: savedCategory.id, variants: { create: variants } },
      });
    }
  }
}

async function remove() {
  const where = { slug: { startsWith: PREFIX } };
  await prisma.providerProduct.deleteMany({ where: { variant: { product: where } } });
  await prisma.productVariant.deleteMany({ where: { product: where } });
  await prisma.product.deleteMany({ where });
  await prisma.category.deleteMany({ where });
}

try {
  const command = process.argv[2];
  if (command === 'add') await add();
  else if (command === 'remove') await remove();
  else throw new Error('Gunakan: add atau remove');

  const where = { slug: { startsWith: PREFIX } };
  console.log(`Database: ${new URL(process.env.DATABASE_URL).pathname}`);
  console.log(`Kategori contoh: ${await prisma.category.count({ where })}`);
  console.log(`Produk contoh: ${await prisma.product.count({ where })}`);
  console.log(`Variant contoh: ${await prisma.productVariant.count({ where: { product: where } })}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

