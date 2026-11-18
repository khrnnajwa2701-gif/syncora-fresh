import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { digiflazzMock } from '../src/integrations/digiflazz.js';
import { MELO_REJECTED, meloMock } from '../src/integrations/melo.js';
import { fulfillOrder, processFulfillmentQueue } from '../src/services/fulfillment.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@melo-test.invalid';
const PREFIX = 'melo-test-';
const SUCCESS_ID = '087800001230';
const FAILED_ID = '087800001232';
const PENDING_ID = '087800001233';
const COST = '10000';
const SELLING = '11000';
const WEBHOOK_SECRET = 'rahasia-webhook-melo-tes';
const originalWebhookSecret = settings.melo.webhookSecret;
let server;
let baseUrl;
let owner;
let buyer;
let orderAdmin;
let meloProvider;
let digiProvider;
let product;
let meloVariant;
let digiVariant;
let routeProduct;
let routeVariant;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');
assert.equal(settings.melo.mode, 'mock', 'Tes Melo hanya boleh memakai mode mock');
assert.equal(settings.digiflazz.mode, 'mock', 'Tes Melo hanya boleh memakai mode mock');

async function cleanup() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const userIds = users.map((user) => user.id);
  const orders = await prisma.order.findMany({ where: { userId: { in: userIds } }, select: { id: true } });
  const orderIds = orders.map((order) => order.id);
  const items = await prisma.orderItem.findMany({ where: { orderId: { in: orderIds } }, select: { id: true } });

  await prisma.activityLog.deleteMany({
    where: { OR: [{ actorId: { in: userIds } }, { entityId: { in: [...orderIds, ...items.map((item) => item.id)] } }] },
  });
  await prisma.walletTransaction.deleteMany({ where: { wallet: { userId: { in: userIds } } } });
  await prisma.refund.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.payment.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  await prisma.wallet.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.providerProduct.deleteMany({ where: { variant: { product: { slug: { startsWith: PREFIX } } } } });
  await prisma.productVariant.deleteMany({ where: { product: { slug: { startsWith: PREFIX } } } });
  await prisma.product.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.category.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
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

async function createPaidOrder(destination, { targetProduct = product, targetVariant = meloVariant } = {}) {
  return prisma.order.create({
    data: {
      orderNumber: `TES-${randomUUID()}`,
      idempotencyKey: randomUUID(),
      userId: buyer.id,
      subtotal: SELLING,
      totalAmount: SELLING,
      paymentMethod: 'QRIS',
      paymentStatus: 'PAID',
      orderStatus: 'PAID',
      items: {
        create: {
          productId: targetProduct.id,
          variantId: targetVariant.id,
          destination,
          productSnapshot: { productName: targetProduct.name, variantName: targetVariant.name, fulfillmentType: 'AUTOMATIC' },
          unitPrice: SELLING,
          unitCost: COST,
          lineTotal: SELLING,
        },
      },
    },
    include: { items: true },
  });
}

async function request(method, path, { user, body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: user.cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, text, body: text && text !== 'OK' ? JSON.parse(text) : null };
}

function sendWebhook(payload, { signature, secret = WEBHOOK_SECRET } = {}) {
  const raw = JSON.stringify(payload);
  const hash = createHmac('sha256', secret).update(raw).digest('hex');
  return fetch(`${baseUrl}/api/webhooks/melo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-H2H-Signature': signature ?? hash },
    body: raw,
  });
}

const callback = (item, status, extra = {}) => ({
  id: randomUUID(),
  buyer_trx_id: item.fulfillmentReference,
  sku_code: 'GAME-10',
  customer_target: '1',
  status,
  serial_number: '',
  is_sandbox: true,
  price_charged: 10000,
  ...extra,
});
const readOrder = (order) => prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
const balance = async () => (await prisma.wallet.findUnique({ where: { userId: buyer.id } }))?.balance.toString() ?? '0';

before(async () => {
  await cleanup();
  settings.melo.webhookSecret = WEBHOOK_SECRET;
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  owner = await createUser('melo_owner', 'OWNER');
  buyer = await createUser('melo_buyer', 'BUYER');
  orderAdmin = await createUser('melo_admin', 'ADMIN', ['order.read', 'order.update']);
  meloProvider = await prisma.provider.upsert({ where: { code: 'MELO' }, update: {}, create: { code: 'MELO', name: 'Melo H2H' } });
  digiProvider = await prisma.provider.upsert({ where: { code: 'DIGIFLAZZ' }, update: {}, create: { code: 'DIGIFLAZZ', name: 'Digiflazz' } });

  const category = await prisma.category.create({ data: { name: 'Tes Melo', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({
    data: {
      name: 'Game Tes',
      slug: `${PREFIX}game`,
      categoryId: category.id,
      fulfillmentType: 'AUTOMATIC',
      inputFields: [{ key: 'userId', label: 'User ID', required: true }],
    },
  });
  meloVariant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Game 10', costPrice: COST, sellingPrice: SELLING },
  });
  digiVariant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Game 10 Digiflazz', costPrice: COST, sellingPrice: SELLING },
  });
  await prisma.providerProduct.create({ data: { providerId: meloProvider.id, variantId: meloVariant.id, providerSku: 'GAME-10' } });
  await prisma.providerProduct.create({ data: { providerId: digiProvider.id, variantId: digiVariant.id, providerSku: 'melo-test-dg' } });

  routeProduct = await prisma.product.create({
    data: { name: 'Rute Tes', slug: `${PREFIX}rute`, categoryId: category.id },
  });
  routeVariant = await prisma.productVariant.create({
    data: { productId: routeProduct.id, name: 'Rute', costPrice: COST, sellingPrice: SELLING },
  });
});

beforeEach(() => {
  meloMock.reset();
  digiflazzMock.reset();
});

after(async () => {
  settings.melo.webhookSecret = originalWebhookSecret;
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('nominal yang dipetakan ke Melo dikirim lewat Melo, bukan Digiflazz', async () => {
  const order = await createPaidOrder({ userId: SUCCESS_ID, zoneId: '1234' });
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(updated.items[0].fulfillmentStatus, 'SUCCESS');
  assert.equal(updated.items[0].providerCode, 'MELO');
  assert.ok(updated.items[0].serialNumber);
  assert.deepEqual(meloMock.calls[0], {
    sku: 'GAME-10',
    target: SUCCESS_ID,
    zone: '1234',
    refId: order.items[0].fulfillmentReference,
    maxPrice: 10000,
  });
  assert.equal(digiflazzMock.calls.length, 0);
});

test('nominal yang dipetakan ke Digiflazz tetap lewat Digiflazz', async () => {
  const order = await createPaidOrder({ phone: SUCCESS_ID }, { targetVariant: digiVariant });
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].providerCode, 'DIGIFLAZZ');
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(digiflazzMock.calls.length, 1);
  assert.equal(meloMock.calls.length, 0);
});

test('pembayaran yang sama tidak mengirim ke Melo dua kali', async () => {
  const order = await createPaidOrder({ userId: SUCCESS_ID });
  await Promise.all(Array.from({ length: 5 }, () => fulfillOrder(order.id)));
  await fulfillOrder(order.id);
  assert.equal(meloMock.calls.length, 1);
});

test('transaksi gagal di Melo di-refund ke saldo pembeli sekali', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder({ userId: FAILED_ID });
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'FAILED');
  assert.equal(updated.orderStatus, 'REFUNDED');
  assert.equal(Number(await balance()), before + 11000);
  assert.equal(await prisma.refund.count({ where: { orderId: order.id } }), 1);
});

test('pending diselesaikan oleh webhook sukses yang bertanda tangan benar', async () => {
  const order = await createPaidOrder({ userId: PENDING_ID });
  await fulfillOrder(order.id);
  let updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');

  const response = await sendWebhook(callback(order.items[0], 'success', { serial_number: 'SN-MELO' }));
  assert.equal(response.status, 200);
  updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(updated.items[0].serialNumber, 'SN-MELO');
});

test('webhook gagal yang berulang hanya me-refund sekali', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder({ userId: PENDING_ID });
  await fulfillOrder(order.id);
  const event = callback(order.items[0], 'failed', { error_code: 'X1', message: 'Gagal kirim' });
  await Promise.all(Array.from({ length: 5 }, () => sendWebhook(event)));
  await sendWebhook(event);

  assert.equal(Number(await balance()), before + 11000);
  assert.equal(await prisma.refund.count({ where: { orderId: order.id } }), 1);
});

test('webhook palsu atau tidak relevan tidak mengubah pesanan', async () => {
  const order = await createPaidOrder({ userId: PENDING_ID });
  await fulfillOrder(order.id);
  const event = callback(order.items[0], 'success');

  const wrong = createHmac('sha256', 'kunci-salah').update(JSON.stringify(event)).digest('hex');
  for (const signature of [wrong, 'abc', '', '0'.repeat(64), `sha256=${wrong}`]) {
    assert.equal((await sendWebhook(event, { signature })).status, 401);
  }
  // Tanda tangan benar, tetapi bukan hasil akhir pesanan ini: diterima (200) lalu diabaikan.
  assert.equal((await sendWebhook({ ...event, event: 'transaction.action_change' })).status, 200);
  assert.equal((await sendWebhook({ ...event, is_sandbox: false })).status, 200);
  assert.equal((await sendWebhook({ ...event, buyer_trx_id: 'tidak-ada' })).status, 200);

  const digiOrder = await createPaidOrder({ phone: PENDING_ID }, { targetVariant: digiVariant });
  await fulfillOrder(digiOrder.id);
  assert.equal((await sendWebhook(callback(digiOrder.items[0], 'success'))).status, 200);

  assert.equal((await readOrder(order)).items[0].fulfillmentStatus, 'PROCESSING');
  assert.equal((await readOrder(digiOrder)).items[0].fulfillmentStatus, 'PROCESSING');
});

test('webhook tanpa Webhook Secret di server ditolak semuanya', async () => {
  const order = await createPaidOrder({ userId: PENDING_ID });
  await fulfillOrder(order.id);
  settings.melo.webhookSecret = undefined;
  try {
    assert.equal((await sendWebhook(callback(order.items[0], 'success'), { secret: '' })).status, 401);
  } finally {
    settings.melo.webhookSecret = WEBHOOK_SECRET;
  }
  assert.equal((await readOrder(order)).items[0].fulfillmentStatus, 'PROCESSING');
});

test('koneksi ke Melo putus tidak dianggap gagal, dicek ulang dengan referensi yang sama', async () => {
  const before = Number(await balance());
  meloMock.setNetworkFailure(true);
  const order = await createPaidOrder({ userId: SUCCESS_ID });
  await fulfillOrder(order.id);

  let updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');
  assert.equal(updated.items[0].providerCode, 'MELO');
  assert.equal(Number(await balance()), before);

  meloMock.setNetworkFailure(false);
  await prisma.orderItem.update({
    where: { id: order.items[0].id },
    data: { updatedAt: new Date(Date.now() - 60 * 1000) },
  });
  await processFulfillmentQueue();

  updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  const refs = meloMock.calls.filter((call) => call.refId === order.items[0].fulfillmentReference);
  assert.equal(refs.length, 2);
  assert.equal(digiflazzMock.calls.length, 0);
});

test('Melo menolak permintaan: masuk tinjauan manual tanpa refund otomatis', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder({ userId: SUCCESS_ID });
  meloMock.setResult(order.items[0].fulfillmentReference, {
    status: 'Gagal',
    rc: MELO_REJECTED,
    message: 'Melo menolak permintaan (HTTP 422): MAX_PRICE_TOO_LOW',
    serialNumber: null,
  });
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
  assert.equal(updated.orderStatus, 'PROCESSING');
  assert.equal(Number(await balance()), before);
});

test('baris lama tanpa provider_code dicek ulang lewat Digiflazz, bukan Melo', async () => {
  const order = await createPaidOrder({ phone: PENDING_ID }, { targetVariant: digiVariant });
  await fulfillOrder(order.id);
  const ref = order.items[0].fulfillmentReference;
  await prisma.orderItem.update({
    where: { id: order.items[0].id },
    data: { providerCode: null, updatedAt: new Date(Date.now() - 60 * 1000) },
  });
  digiflazzMock.setResult(ref, { status: 'Sukses', rc: '00', message: 'Transaksi Sukses', serialNumber: 'SN-LAMA' });
  await processFulfillmentQueue();

  assert.equal((await readOrder(order)).orderStatus, 'SUCCESS');
  assert.ok(digiflazzMock.calls.filter((call) => call.refId === ref).length >= 2);
  assert.equal(meloMock.calls.filter((call) => call.refId === ref).length, 0);
});

test('mode Melo bukan live tidak menerima pesanan dari pembayaran sungguhan', async () => {
  const previous = settings.npay.mode;
  settings.npay.mode = 'live';
  let order;
  try {
    order = await createPaidOrder({ userId: SUCCESS_ID });
    await fulfillOrder(order.id);
  } finally {
    settings.npay.mode = previous;
  }
  assert.equal(meloMock.calls.length, 0);
  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
  assert.equal(updated.items[0].providerCode, null);
});

test('pemetaan SKU ke Melo: hanya yang berizin, satu nominal satu provider', async () => {
  const skuPath = `/api/admin/provider/variants/${routeVariant.id}/sku`;
  const modePath = `/api/admin/provider/products/${routeProduct.id}/fulfillment`;
  const melo = (sku) => ({ sku, provider: 'MELO' });

  assert.equal((await request('PUT', skuPath, { user: orderAdmin, body: melo('route-1') })).status, 403);
  const bad = await request('PUT', skuPath, { user: owner, body: { sku: 'route-1', provider: 'ABC' } });
  assert.ok(bad.status >= 400 && bad.status < 500);

  const saved = await request('PUT', skuPath, { user: owner, body: melo('route-1') });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.provider, 'MELO');
  assert.equal(await prisma.providerProduct.count({ where: { variantId: routeVariant.id, providerId: meloProvider.id } }), 1);

  // Sudah di Melo, tidak boleh juga dipetakan ke Digiflazz (cek ulang bisa salah alamat).
  assert.equal((await request('PUT', skuPath, { user: owner, body: { sku: 'route-dg' } })).status, 409);
  assert.equal(await prisma.providerProduct.count({ where: { variantId: routeVariant.id } }), 1);

  // Mode otomatis cukup dengan SKU dari provider mana pun.
  assert.equal((await request('PATCH', modePath, { user: owner, body: { fulfillmentType: 'AUTOMATIC' } })).status, 200);

  await request('PATCH', modePath, { user: owner, body: { fulfillmentType: 'MANUAL' } });
  assert.equal((await request('PUT', skuPath, { user: owner, body: { sku: null, provider: 'MELO' } })).status, 200);
  assert.equal(await prisma.providerProduct.count({ where: { variantId: routeVariant.id } }), 0);
});

test('daftar harga dan saldo bisa dipilih per provider', async () => {
  const melo = await request('GET', '/api/admin/provider/prices?provider=MELO', { user: owner });
  assert.equal(melo.status, 200);
  const entry = melo.body.items.find((item) => item.sku === 'GAME-10');
  assert.equal(entry.providerPrice, 10000);
  assert.equal(entry.costBelowProvider, false);

  const digi = await request('GET', '/api/admin/provider/prices', { user: owner });
  assert.equal(digi.status, 200);
  assert.equal(digi.body.items.some((item) => item.sku === 'GAME-10'), false);
  assert.equal((await request('GET', '/api/admin/provider/prices?provider=MELO', { user: orderAdmin })).status, 403);

  let result = await request('GET', '/api/admin/provider/balance?provider=MELO', { user: owner });
  assert.equal(result.body.ok, true);
  assert.equal(result.body.balance, 500000);
  assert.equal(result.body.mode, 'mock');

  meloMock.setBalance(50000);
  result = await request('GET', '/api/admin/provider/balance?provider=MELO', { user: owner });
  assert.equal(result.body.low, true);

  meloMock.setNetworkFailure(true);
  result = await request('GET', '/api/admin/provider/balance?provider=MELO', { user: owner });
  assert.equal(result.body.ok, false);
  assert.equal(result.text.includes('terputus'), false);
});

test('kode galat panjang dari Melo tetap tercatat: FAILED, refund sekali, rc muat di kolom', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder({ userId: PENDING_ID });
  await fulfillOrder(order.id);
  const event = callback(order.items[0], 'failed', { error_code: 'PROVIDER_PRICE_CHANGED', message: 'Harga berubah' });
  await sendWebhook(event);
  await sendWebhook(event);

  assert.equal((await readOrder(order)).items[0].fulfillmentStatus, 'FAILED');
  assert.equal(Number(await balance()), before + 11000);
  const logs = await prisma.providerLog.findMany({ where: { orderItemId: order.items[0].id, action: 'webhook' } });
  assert.ok(logs.length >= 1);
  assert.ok(logs.every((log) => (log.rc ?? '').length <= 10));
});

test('Digiflazz dimatikan (off): pesanan Digiflazz masuk manual, tidak dikirim', async () => {
  const previous = settings.digiflazz.mode;
  settings.digiflazz.mode = 'off';
  let order;
  try {
    order = await createPaidOrder({ phone: SUCCESS_ID }, { targetVariant: digiVariant });
    await fulfillOrder(order.id);
  } finally {
    settings.digiflazz.mode = previous;
  }
  assert.equal(digiflazzMock.calls.length, 0);
  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
  assert.equal(updated.items[0].providerCode, null);
});

test('webhook Digiflazz tanpa secret di server ditolak, bukan error server', async () => {
  const previous = settings.digiflazz.webhookSecret;
  settings.digiflazz.webhookSecret = undefined;
  try {
    const response = await fetch(`${baseUrl}/api/webhooks/digiflazz`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Hub-Signature': `sha1=${'0'.repeat(40)}` },
      body: JSON.stringify({ data: { ref_id: 'x' } }),
    });
    assert.equal(response.status, 401);
  } finally {
    settings.digiflazz.webhookSecret = previous;
  }
});
