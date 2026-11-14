import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@badges-test.invalid';
const PREFIX = 'badges-test-';
let server;
let baseUrl;
let owner;
let buyer;
let variant;
let product;
let supportCategory;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const byUser = { user: { email: { endsWith: DOMAIN } } };
  await prisma.paymentWebhook.deleteMany({ where: { eventKey: { startsWith: PREFIX } } });
  await prisma.supportTicket.deleteMany({ where: byUser });
  await prisma.orderItem.deleteMany({ where: { order: byUser } });
  await prisma.order.deleteMany({ where: byUser });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-tes-123'),
      roleId: role.id,
      userPermissions: { create: permissions.map((p) => ({ permissionId: p.id })) },
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
}

async function badges(user) {
  const response = await fetch(`${baseUrl}/api/admin/badges`, { headers: user ? { Cookie: user.cookie } : {} });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

function createOrder(fulfillmentStatus) {
  return prisma.order.create({
    data: {
      orderNumber: `TES-${randomUUID()}`,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: '11000',
      totalAmount: '11000',
      paymentMethod: 'QRIS',
      paymentStatus: 'PAID',
      orderStatus: 'PAID',
      items: {
        create: {
          productId: product.id,
          variantId: variant.id,
          destination: { phone: '087800000000' },
          productSnapshot: { productName: product.name, variantName: variant.name, fulfillmentType: 'MANUAL' },
          unitPrice: '11000',
          unitCost: '10000',
          lineTotal: '11000',
          fulfillmentStatus,
        },
      },
    },
  });
}

function createWebhook(status, receivedAt) {
  return prisma.paymentWebhook.create({
    data: {
      gateway: 'NPAY',
      eventKey: `${PREFIX}${randomUUID()}`,
      signatureValid: true,
      payload: {},
      status,
      receivedAt,
    },
  });
}

function createTicket(status) {
  return prisma.supportTicket.create({
    data: {
      ticketNumber: `TKT-SYNC-${randomInt(1_000_000_000, 9_000_000_000)}`,
      userId: buyer.id,
      supportCategoryId: supportCategory.id,
      subject: 'Tes lencana',
      description: 'Tes lencana angka panel admin',
      status,
    },
  });
}

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  owner = await createUser('bdg_owner', 'OWNER');
  buyer = await createUser('bdg_buyer', 'BUYER');
  supportCategory = await prisma.supportCategory.findFirstOrThrow({ where: { slug: 'lainnya' } });
  const category = await prisma.category.create({ data: { name: 'Tes', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({ data: { name: 'Manual Tes', slug: `${PREFIX}manual`, categoryId: category.id } });
  variant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Manual', costPrice: '10000', sellingPrice: '11000' },
  });
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('lencana hanya untuk staf yang sudah login', async () => {
  assert.equal((await badges(null)).status, 401);
  assert.equal((await badges(buyer)).status, 403);
  const result = await badges(owner);
  assert.equal(result.status, 200);
  assert.equal(typeof result.body.badges.orders, 'number');
  assert.equal(typeof result.body.badges.tickets, 'number');
  assert.equal(typeof result.body.badges.webhooks, 'number');
});

test('hanya pesanan manual dan tiket OPEN yang dihitung', async () => {
  const before = (await badges(owner)).body.badges;

  await createOrder('SUCCESS');
  await createOrder('PENDING');
  await createTicket('RESOLVED');
  await createTicket('CLOSED');
  const unchanged = (await badges(owner)).body.badges;
  assert.deepEqual(unchanged, before);

  await createOrder('MANUAL_REQUIRED');
  await createTicket('OPEN');
  const after = (await badges(owner)).body.badges;
  assert.equal(after.orders, before.orders + 1);
  assert.equal(after.tickets, before.tickets + 1);
});

test('hanya webhook gagal dalam 24 jam terakhir yang dihitung', async () => {
  const before = (await badges(owner)).body.badges;

  await createWebhook('PROCESSED', new Date());
  await createWebhook('FAILED', new Date(Date.now() - 2 * 24 * 60 * 60 * 1000));
  const unchanged = (await badges(owner)).body.badges;
  assert.equal(unchanged.webhooks, before.webhooks);

  await createWebhook('FAILED', new Date());
  await createWebhook('REJECTED', new Date());
  const after = (await badges(owner)).body.badges;
  assert.equal(after.webhooks, before.webhooks + 2);
});

test('angka dibatasi sesuai izin admin', async () => {
  const orderOnly = await createUser('bdg_order', 'ADMIN', ['order.read']);
  const ticketOnly = await createUser('bdg_ticket', 'ADMIN', ['support.read']);
  const neither = await createUser('bdg_none', 'ADMIN', ['product.read']);

  const orders = await badges(orderOnly);
  assert.equal(orders.status, 200);
  assert.deepEqual(Object.keys(orders.body.badges), ['orders']);

  const tickets = await badges(ticketOnly);
  assert.equal(tickets.status, 200);
  assert.deepEqual(Object.keys(tickets.body.badges), ['tickets']);

  const transactionOnly = await createUser('bdg_tx', 'ADMIN', ['transaction.read']);
  const transactions = await badges(transactionOnly);
  assert.equal(transactions.status, 200);
  assert.deepEqual(Object.keys(transactions.body.badges), ['webhooks']);

  const none = await badges(neither);
  assert.equal(none.status, 200);
  assert.deepEqual(none.body.badges, {});
});
