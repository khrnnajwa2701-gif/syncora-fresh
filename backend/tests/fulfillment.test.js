import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { digiflazzMock } from '../src/integrations/digiflazz.js';
import { fulfillOrder, processFulfillmentQueue } from '../src/services/fulfillment.service.js';
import { applyWalletEntry } from '../src/services/ledger.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@fulfillment-test.invalid';
const PREFIX = 'fulfill-test-';
const SUCCESS_NO = '087800001230';
const FAILED_NO = '087800001232';
const PENDING_NO = '087800001233';
const COST = '10000';
const SELLING = '11000';
let server;
let baseUrl;
let owner;
let buyer;
let orderAdmin;
let provider;
let product;
let variant;
let manualProduct;
let manualVariant;

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');
assert.equal(settings.digiflazz.mode, 'mock', 'Tes pengiriman hanya boleh memakai mode mock');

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

async function createPaidOrder(phone, { targetProduct = product, targetVariant = variant, fulfillmentType = 'AUTOMATIC' } = {}) {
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
          destination: { phone },
          productSnapshot: { productName: targetProduct.name, variantName: targetVariant.name, fulfillmentType },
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

function sendWebhook(payload, { signature, userAgent = 'Digiflazz-Hookshot' } = {}) {
  const raw = JSON.stringify(payload);
  const hash = createHmac('sha1', settings.digiflazz.webhookSecret).update(raw).digest('hex');
  return fetch(`${baseUrl}/api/webhooks/digiflazz`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': userAgent,
      'X-Hub-Signature': signature ?? `sha1=${hash}`,
      'X-Digiflazz-Event': 'update',
    },
    body: raw,
  });
}

const webhookData = (item, status, rc, sn = '') => ({
  data: { ref_id: item.fulfillmentReference, status, rc, message: status, sn, price: 10000 },
});
const readOrder = (order) => prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: { items: true } });
const balance = async () => (await prisma.wallet.findUnique({ where: { userId: buyer.id } }))?.balance.toString() ?? '0';

before(async () => {
  await cleanup();
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  owner = await createUser('ful_owner', 'OWNER');
  buyer = await createUser('ful_buyer', 'BUYER');
  orderAdmin = await createUser('ful_admin', 'ADMIN', ['order.read', 'order.update']);
  provider = await prisma.provider.findUniqueOrThrow({ where: { code: 'DIGIFLAZZ' } });

  const category = await prisma.category.create({ data: { name: 'Tes', slug: `${PREFIX}kategori` } });
  product = await prisma.product.create({
    data: {
      name: 'Pulsa Tes',
      slug: `${PREFIX}pulsa`,
      categoryId: category.id,
      fulfillmentType: 'AUTOMATIC',
      inputFields: [{ key: 'phone', label: 'Nomor HP', required: true }],
    },
  });
  variant = await prisma.productVariant.create({
    data: { productId: product.id, name: 'Pulsa 10.000', costPrice: COST, sellingPrice: SELLING },
  });
  await prisma.providerProduct.create({
    data: { providerId: provider.id, variantId: variant.id, providerSku: 'xld10' },
  });
  manualProduct = await prisma.product.create({
    data: { name: 'Manual Tes', slug: `${PREFIX}manual`, categoryId: category.id },
  });
  manualVariant = await prisma.productVariant.create({
    data: { productId: manualProduct.id, name: 'Manual', costPrice: COST, sellingPrice: SELLING },
  });
});

beforeEach(() => digiflazzMock.reset());

after(async () => {
  await cleanup();
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

test('transaksi sukses mengirim data benar dan menyelesaikan pesanan', async () => {
  const order = await createPaidOrder(SUCCESS_NO);
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(updated.items[0].fulfillmentStatus, 'SUCCESS');
  assert.ok(updated.items[0].serialNumber);
  assert.deepEqual(digiflazzMock.calls[0], {
    sku: 'xld10',
    customerNo: SUCCESS_NO,
    refId: order.items[0].fulfillmentReference,
    maxPrice: 10000,
  });
});

test('pembayaran yang sama tidak mengirim produk dua kali', async () => {
  const order = await createPaidOrder(SUCCESS_NO);
  await Promise.all(Array.from({ length: 5 }, () => fulfillOrder(order.id)));
  await fulfillOrder(order.id);
  assert.equal(digiflazzMock.calls.length, 1);
});

test('transaksi gagal otomatis di-refund sekali ke saldo', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder(FAILED_NO);
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'FAILED');
  assert.equal(updated.orderStatus, 'REFUNDED');
  assert.equal(Number(await balance()), before + 11000);
  assert.equal(await prisma.refund.count({ where: { orderId: order.id } }), 1);
});

test('pending diselesaikan oleh webhook sukses', async () => {
  const order = await createPaidOrder(PENDING_NO);
  await fulfillOrder(order.id);
  let updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'PROCESSING');
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');

  const response = await sendWebhook(webhookData(order.items[0], 'Sukses', '00', 'SN-WEBHOOK'));
  assert.equal(response.status, 200);
  updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(updated.items[0].serialNumber, 'SN-WEBHOOK');
});

test('webhook gagal yang berulang hanya me-refund sekali', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder(PENDING_NO);
  await fulfillOrder(order.id);
  const event = webhookData(order.items[0], 'Gagal', '02');
  await Promise.all(Array.from({ length: 5 }, () => sendWebhook(event)));
  await sendWebhook(event);

  assert.equal(Number(await balance()), before + 11000);
  assert.equal(await prisma.refund.count({ where: { orderId: order.id } }), 1);
});

test('webhook palsu ditolak, ping dan jenis lain diabaikan', async () => {
  const order = await createPaidOrder(PENDING_NO);
  await fulfillOrder(order.id);
  const event = webhookData(order.items[0], 'Sukses', '00');
  const wrong = createHmac('sha1', 'kunci-salah').update(JSON.stringify(event)).digest('hex');

  for (const signature of [`sha1=${wrong}`, 'abc', 'sha1=', '0'.repeat(40)]) {
    assert.equal((await sendWebhook(event, { signature })).status, 401);
  }
  assert.equal((await sendWebhook(event, { userAgent: 'Digiflazz-Pasca-Hookshot' })).status, 200);
  const ping = await sendWebhook({ sed: 'abc', hook_id: '11', hook: { secret: 'rahasia-ping' } });
  assert.equal(ping.status, 200);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');
  const logs = await prisma.providerLog.findMany({ where: { orderItemId: order.items[0].id } });
  assert.equal(JSON.stringify(logs).includes('rahasia-ping'), false);
});

test('koneksi putus tidak dianggap gagal dan dicek ulang dengan ref_id yang sama', async () => {
  const before = Number(await balance());
  digiflazzMock.setNetworkFailure(true);
  const order = await createPaidOrder(SUCCESS_NO);
  await fulfillOrder(order.id);

  let updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');
  assert.equal(Number(await balance()), before);

  digiflazzMock.setNetworkFailure(false);
  await prisma.orderItem.update({
    where: { id: order.items[0].id },
    data: { updatedAt: new Date(Date.now() - 60 * 1000) },
  });
  await processFulfillmentQueue();

  updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(digiflazzMock.calls[0].refId, digiflazzMock.calls[1].refId);
});

test('masalah sistem masuk tinjauan manual, lalu admin menyelesaikannya', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder(SUCCESS_NO);
  digiflazzMock.setResult(order.items[0].fulfillmentReference, { status: 'Gagal', rc: '44', message: 'Saldo tidak cukup' });
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
  assert.equal(updated.orderStatus, 'PROCESSING');
  assert.equal(Number(await balance()), before);

  const path = `/api/admin/orders/${order.id}/items/${order.items[0].id}/resolve`;
  const body = { status: 'FAILED' };
  assert.equal((await request('POST', path, { user: buyer, body })).status, 403);
  assert.equal((await request('POST', path, { user: orderAdmin, body })).status, 200);
  assert.equal((await request('POST', path, { user: orderAdmin, body })).status, 409);

  const final = await readOrder(order);
  assert.equal(final.orderStatus, 'REFUNDED');
  assert.equal(Number(await balance()), before + 11000);
});

test('batas transaksi tidak dianggap gagal', async () => {
  const order = await createPaidOrder(SUCCESS_NO);
  digiflazzMock.setResult(order.items[0].fulfillmentReference, { status: 'Gagal', rc: '85', message: 'Limit' });
  await fulfillOrder(order.id);
  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');
});

test('status tak dikenal tidak dianggap gagal dan tidak memicu refund', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder(SUCCESS_NO);
  digiflazzMock.setResult(order.items[0].fulfillmentReference, { status: 'Tidak dikenal', rc: '77', message: 'Respons aneh' });
  await fulfillOrder(order.id);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');
  assert.equal(updated.orderStatus, 'PROCESSING');
  assert.equal(Number(await balance()), before);
});

test('produk manual tidak dikirim ke provider dan bisa diselesaikan admin', async () => {
  const order = await createPaidOrder(SUCCESS_NO, {
    targetProduct: manualProduct,
    targetVariant: manualVariant,
    fulfillmentType: 'MANUAL',
  });
  await fulfillOrder(order.id);
  assert.equal(digiflazzMock.calls.length, 0);

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
  const path = `/api/admin/orders/${order.id}/items/${order.items[0].id}/resolve`;
  const result = await request('POST', path, { user: orderAdmin, body: { status: 'SUCCESS', serialNumber: 'KODE-123' } });
  assert.equal(result.status, 200);
  const buyerView = await request('GET', `/api/orders/${order.id}`, { user: buyer });
  assert.equal(buyerView.body.order.orderStatus, 'SUCCESS');
  assert.equal(buyerView.body.order.items[0].serialNumber, 'KODE-123');
  assert.equal(buyerView.text.includes('unitCost'), false);
});

test('otomatis tanpa pemetaan SKU masuk tinjauan manual', async () => {
  const order = await createPaidOrder(SUCCESS_NO, { targetProduct: manualProduct, targetVariant: manualVariant });
  await fulfillOrder(order.id);
  assert.equal(digiflazzMock.calls.length, 0);
  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
});

test('gagal setelah sukses hanya dicatat untuk ditinjau', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder(SUCCESS_NO);
  await fulfillOrder(order.id);
  await sendWebhook(webhookData(order.items[0], 'Gagal', '74'));

  const updated = await readOrder(order);
  assert.equal(updated.orderStatus, 'SUCCESS');
  assert.equal(Number(await balance()), before);
  assert.equal(
    await prisma.activityLog.count({ where: { action: 'fulfillment.changed_after_success', entityId: order.items[0].id } }),
    1,
  );
});

test('pengaturan SKU dan mode pengiriman hanya untuk yang berizin', async () => {
  const skuPath = `/api/admin/provider/variants/${manualVariant.id}/sku`;
  const modePath = `/api/admin/provider/products/${manualProduct.id}/fulfillment`;
  assert.equal((await request('PUT', skuPath, { user: orderAdmin, body: { sku: 'abc' } })).status, 403);
  assert.equal((await request('PUT', skuPath, { user: owner, body: { sku: 'xld10' } })).status, 409);

  const auto = { fulfillmentType: 'AUTOMATIC' };
  assert.equal((await request('PATCH', modePath, { user: owner, body: auto })).status, 400);
  assert.equal((await request('PUT', skuPath, { user: owner, body: { sku: 'manual-tes' } })).status, 200);
  assert.equal((await request('PATCH', modePath, { user: owner, body: auto })).status, 200);

  await request('PATCH', modePath, { user: owner, body: { fulfillmentType: 'MANUAL' } });
  await request('PUT', skuPath, { user: owner, body: { sku: null } });
});

test('daftar harga menandai modal di bawah harga provider', async () => {
  await prisma.productVariant.update({ where: { id: variant.id }, data: { costPrice: '9000' } });
  const result = await request('GET', '/api/admin/provider/prices', { user: owner });
  await prisma.productVariant.update({ where: { id: variant.id }, data: { costPrice: COST } });

  assert.equal(result.status, 200);
  const entry = result.body.items.find((item) => item.sku === 'xld10');
  assert.equal(entry.providerPrice, 10000);
  assert.equal(entry.costBelowProvider, true);
  assert.equal((await request('GET', '/api/admin/provider/prices', { user: orderAdmin })).status, 403);
});

test('bayar dengan saldo langsung memicu pengiriman', async () => {
  await prisma.$transaction((tx) =>
    applyWalletEntry(tx, {
      userId: buyer.id,
      type: 'CREDIT',
      source: 'ADJUSTMENT',
      amount: SELLING,
      idempotencyKey: `test-fund:${randomUUID()}`,
    }),
  );
  const created = await createPaidOrder(SUCCESS_NO);
  const order = await prisma.order.update({
    where: { id: created.id },
    data: { paymentMethod: 'WALLET', paymentStatus: 'UNPAID', orderStatus: 'PENDING' },
  });
  const result = await request('POST', `/api/orders/${order.id}/payments/wallet`, { user: buyer });
  assert.equal(result.status, 200);

  let current;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    current = await readOrder(order);
    if (current.orderStatus === 'SUCCESS') break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(current.orderStatus, 'SUCCESS');
  assert.equal(digiflazzMock.calls.length, 1);
});
test('pesanan lama yang baru mulai diproses tidak dianggap pending lebih dari 24 jam', async () => {
  const order = await createPaidOrder(PENDING_NO);
  await fulfillOrder(order.id);
  const itemId = order.items[0].id;
  await prisma.orderItem.update({
    where: { id: itemId },
    data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
  });
  await processFulfillmentQueue();

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'PROCESSING');
  // Dirapikan supaya tidak mengganggu tes berikutnya.
  await prisma.orderItem.update({ where: { id: itemId }, data: { fulfillmentStatus: 'FAILED' } });
});
test('item PROCESSING lama tanpa waktu mulai tetap dihitung dari waktu dibuat', async () => {
  const order = await createPaidOrder(PENDING_NO);
  await fulfillOrder(order.id);
  await prisma.orderItem.update({
    where: { id: order.items[0].id },
    data: { createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000), processingStartedAt: null },
  });
  await processFulfillmentQueue();

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
});
test('pending lebih dari 24 jam diteruskan ke admin tanpa refund', async () => {
  const before = Number(await balance());
  const order = await createPaidOrder(PENDING_NO);
  await fulfillOrder(order.id);
  await prisma.orderItem.update({
    where: { id: order.items[0].id },
    data: { processingStartedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
  });
  await processFulfillmentQueue();

  const updated = await readOrder(order);
  assert.equal(updated.items[0].fulfillmentStatus, 'MANUAL_REQUIRED');
  assert.equal(Number(await balance()), before);
});
