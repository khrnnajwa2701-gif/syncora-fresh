import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@wishlist-test.invalid';
const SLUG = 'tes-wishlist';
let server;
let baseUrl;
let product;
let hidden;
const u = {};

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  await prisma.wishlistItem.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: SLUG } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: SLUG } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: SLUG } } });
  await prisma.wallet.deleteMany({ where: { user: { email: { endsWith: DOMAIN } } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, roleName) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-wishlist-1'),
      roleId: role.id,
      ...(roleName === 'BUYER' ? { wallet: { create: {} } } : {}),
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
}

async function createProduct(category, slug, { active = true } = {}) {
  return prisma.product.create({
    data: {
      categoryId: category.id,
      name: `Tes Wishlist ${slug}`,
      slug,
      isActive: active,
      variants: { create: [{ name: '100 Diamond', costPrice: 9000, sellingPrice: 10000 }] },
    },
  });
}

async function api(user, method, path) {
  const response = await fetch(`${baseUrl}/api${path}`, { method, headers: user ? { Cookie: user.cookie } : {} });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

before(async () => {
  await cleanup();
  u.buyer = await createUser('wl_buyer', 'BUYER');
  u.other = await createUser('wl_lain', 'BUYER');
  u.owner = await createUser('wl_owner', 'OWNER');
  const category = await prisma.category.create({ data: { name: 'Tes Wishlist', slug: SLUG } });
  product = await createProduct(category, `${SLUG}-aktif`);
  hidden = await createProduct(category, `${SLUG}-nonaktif`, { active: false });
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('pembeli menyimpan, melihat, dan menghapus produk dari wishlist', async () => {
  assert.equal((await api(u.buyer, 'PUT', `/wishlist/${product.id}`)).status, 201);
  const again = await api(u.buyer, 'PUT', `/wishlist/${product.id}`);
  assert.equal(again.status, 200);
  assert.equal(again.body.added, false);

  const list = await api(u.buyer, 'GET', '/wishlist');
  assert.equal(list.status, 200);
  assert.equal(list.body.items.length, 1);
  assert.equal(list.body.items[0].product.slug, product.slug);
  assert.equal(Number(list.body.items[0].product.startingPrice), 10000);
  assert.equal(list.body.items[0].available, true);
  assert.equal(list.body.items[0].product.costPrice, undefined);

  assert.equal((await api(u.buyer, 'DELETE', `/wishlist/${product.id}`)).body.removed, true);
  assert.equal((await api(u.buyer, 'DELETE', `/wishlist/${product.id}`)).body.removed, false);
  assert.equal((await api(u.buyer, 'GET', '/wishlist')).body.items.length, 0);
});

test('wishlist setiap pembeli terpisah', async () => {
  await api(u.buyer, 'PUT', `/wishlist/${product.id}`);
  assert.equal((await api(u.other, 'GET', '/wishlist')).body.items.length, 0);
  await api(u.other, 'DELETE', `/wishlist/${product.id}`);
  assert.equal((await api(u.buyer, 'GET', '/wishlist')).body.items.length, 1);
});

test('hanya pembeli yang punya wishlist', async () => {
  assert.equal((await api(null, 'GET', '/wishlist')).status, 401);
  assert.equal((await api(u.owner, 'GET', '/wishlist')).status, 403);
  assert.equal((await api(u.owner, 'PUT', `/wishlist/${product.id}`)).status, 403);
});

test('produk nonaktif atau tidak valid tidak bisa disimpan', async () => {
  assert.equal((await api(u.buyer, 'PUT', `/wishlist/${hidden.id}`)).status, 404);
  assert.equal((await api(u.buyer, 'PUT', '/wishlist/bukan-uuid')).status, 400);
});

test('produk yang dinonaktifkan tetap terlihat di wishlist sebagai tidak tersedia', async () => {
  await api(u.other, 'PUT', `/wishlist/${product.id}`);
  await prisma.product.update({ where: { id: product.id }, data: { isActive: false } });
  try {
    const list = await api(u.other, 'GET', '/wishlist');
    assert.equal(list.body.items[0].available, false);
  } finally {
    await prisma.product.update({ where: { id: product.id }, data: { isActive: true } });
  }
});
