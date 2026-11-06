import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@support-test.invalid';
const LEAD_PERMISSIONS = [
  'support.read', 'support.reply', 'support.assign',
  'support.update_status', 'support.internal_note', 'support.manage_categories',
];
let server;
let baseUrl;
let category;
const u = {};

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const byUser = { user: { email: { endsWith: DOMAIN } } };
  await prisma.supportTicket.deleteMany({ where: byUser });
  await prisma.supportCategory.deleteMany({ where: { slug: { startsWith: 'tes-support-' } } });
  await prisma.activityLog.deleteMany({ where: { actor: { email: { endsWith: DOMAIN } } } });
  await prisma.order.deleteMany({ where: byUser });
  await prisma.wallet.deleteMany({ where: byUser });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
  await prisma.systemSetting.updateMany({ where: { key: 'support.ticket.enabled' }, data: { value: true } });
}

async function createUser(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-support-123'),
      roleId: role.id,
      ...(roleName === 'BUYER' ? { wallet: { create: {} } } : {}),
      userPermissions: { create: permissions.map((permission) => ({ permissionId: permission.id })) },
    },
  });
  return { ...user, cookie: `${settings.sessionCookieName}=${signSessionToken(user)}` };
}

async function api(user, method, path, body) {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Cookie: user.cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

async function newTicket(user, extra = {}) {
  const result = await api(user, 'POST', '/support/tickets', {
    categoryId: category.id,
    subject: 'Diamond belum masuk',
    description: 'Sudah bayar tapi diamond belum masuk ke akun game.',
    ...extra,
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body.ticket;
}

function createOrder(user) {
  return prisma.order.create({
    data: {
      orderNumber: `SYN-TES-${randomBytes(5).toString('hex').toUpperCase()}`,
      idempotencyKey: randomBytes(8).toString('hex'),
      userId: user.id,
      subtotal: 10000,
      totalAmount: 10000,
      paymentMethod: 'QRIS',
    },
  });
}

function countNotifications(user, title) {
  return prisma.notification.count({ where: { userId: user.id, title } });
}

before(async () => {
  await cleanup();
  u.buyer = await createUser('sup_buyer', 'BUYER');
  u.buyer2 = await createUser('sup_buyer_dua', 'BUYER');
  u.other = await createUser('sup_lain', 'BUYER');
  u.owner = await createUser('sup_owner', 'OWNER');
  u.agent = await createUser('sup_agen', 'ADMIN', ['support.read', 'support.reply']);
  u.lead = await createUser('sup_lead', 'ADMIN', LEAD_PERMISSIONS);
  u.noPerm = await createUser('sup_tanpa', 'ADMIN', ['order.read']);
  category = await prisma.supportCategory.findFirstOrThrow({ where: { slug: 'lainnya' } });
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('pembeli membuat tiket dengan nomor berurutan, dan notifikasi terkirim', async () => {
  const ownerBefore = await countNotifications(u.owner, 'Tiket bantuan baru');
  const first = await newTicket(u.buyer);
  const second = await newTicket(u.buyer);

  assert.match(first.ticketNumber, /^TKT-SYNC-\d{6,}$/);
  assert.equal(first.status, 'OPEN');
  assert.ok(Number(second.ticketNumber.slice(9)) > Number(first.ticketNumber.slice(9)));
  assert.ok(await countNotifications(u.buyer, 'Tiket bantuan dibuat') >= 2);
  assert.equal(await countNotifications(u.owner, 'Tiket bantuan baru'), ownerBefore + 2);
  assert.ok(await countNotifications(u.agent, 'Tiket bantuan baru') >= 2);
  assert.equal(await countNotifications(u.noPerm, 'Tiket bantuan baru'), 0);
});

test('nomor tiket tetap unik walau dibuat bersamaan', async () => {
  const results = await Promise.all(Array.from({ length: 5 }, () => newTicket(u.other)));
  assert.equal(new Set(results.map((ticket) => ticket.ticketNumber)).size, 5);
});

test('tiket hanya bisa dihubungkan ke pesanan milik sendiri', async () => {
  const mine = await createOrder(u.buyer);
  const theirs = await createOrder(u.other);

  const linked = await newTicket(u.buyer, { orderNumber: mine.orderNumber });
  assert.equal(linked.order.orderNumber, mine.orderNumber);

  const stolen = await api(u.buyer, 'POST', '/support/tickets', {
    categoryId: category.id, subject: 'Pesanan orang', description: 'Mencoba memakai pesanan orang lain.', orderNumber: theirs.orderNumber,
  });
  assert.equal(stolen.status, 400);
});

test('hanya pembeli yang bisa membuat tiket, dan data divalidasi', async () => {
  assert.equal((await api(null, 'POST', '/support/tickets', {})).status, 401);
  const owner = await api(u.owner, 'POST', '/support/tickets', {
    categoryId: category.id, subject: 'Tes owner', description: 'Owner tidak boleh membuat tiket.',
  });
  assert.equal(owner.status, 403);
  const invalid = await api(u.buyer, 'POST', '/support/tickets', { categoryId: category.id, subject: 'x', description: 'pendek' });
  assert.equal(invalid.status, 400);
});

test('pembeli tidak bisa melihat atau membalas tiket pembeli lain', async () => {
  const ticket = await newTicket(u.buyer);

  assert.equal((await api(u.other, 'GET', `/support/tickets/${ticket.id}`)).status, 404);
  assert.equal((await api(u.other, 'POST', `/support/tickets/${ticket.id}/messages`, { message: 'halo' })).status, 404);
  const otherList = await api(u.other, 'GET', '/support/tickets');
  assert.ok(!otherList.body.tickets.some((item) => item.id === ticket.id));
  const ownList = await api(u.buyer, 'GET', '/support/tickets');
  assert.ok(ownList.body.tickets.some((item) => item.id === ticket.id));
  assert.equal((await api(u.buyer, 'GET', '/support/tickets/bukan-uuid')).status, 400);
});

test('izin admin diperiksa untuk setiap tindakan', async () => {
  const ticket = await newTicket(u.buyer);

  assert.equal((await api(u.buyer, 'GET', '/admin/support/tickets')).status, 403);
  assert.equal((await api(u.noPerm, 'GET', '/admin/support/tickets')).status, 403);
  assert.equal((await api(u.noPerm, 'GET', `/admin/support/tickets/${ticket.id}`)).status, 403);

  const list = await api(u.agent, 'GET', `/admin/support/tickets?q=${ticket.ticketNumber}`);
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.tickets.map((item) => item.id), [ticket.id]);

  assert.equal((await api(u.agent, 'PATCH', `/admin/support/tickets/${ticket.id}/status`, { status: 'IN_PROGRESS' })).status, 403);
  assert.equal((await api(u.agent, 'POST', `/admin/support/tickets/${ticket.id}/notes`, { message: 'rahasia' })).status, 403);
  assert.equal((await api(u.agent, 'PATCH', `/admin/support/tickets/${ticket.id}/assign`, { adminId: u.agent.id })).status, 403);
  assert.equal((await api(u.agent, 'POST', '/admin/support/categories', { name: 'Tes', slug: 'tes-support-agen' })).status, 403);
});

test('catatan internal tidak pernah terlihat oleh pembeli', async () => {
  const ticket = await newTicket(u.buyer);
  const secret = 'CATATAN-INTERNAL-RAHASIA-123';

  assert.equal((await api(u.lead, 'POST', `/admin/support/tickets/${ticket.id}/notes`, { message: secret })).status, 201);

  const buyerView = await api(u.buyer, 'GET', `/support/tickets/${ticket.id}`);
  assert.equal(buyerView.status, 200);
  assert.ok(!JSON.stringify(buyerView.body).includes(secret));
  assert.ok(!buyerView.body.ticket.events.some((event) => event.eventType === 'INTERNAL_NOTE'));
  assert.equal(buyerView.body.ticket.status, 'OPEN');

  const agentView = await api(u.agent, 'GET', `/admin/support/tickets/${ticket.id}`);
  assert.ok(!JSON.stringify(agentView.body).includes(secret));

  const leadView = await api(u.lead, 'GET', `/admin/support/tickets/${ticket.id}`);
  assert.ok(leadView.body.ticket.messages.some((item) => item.isInternal && item.message === secret));

  const row = await prisma.supportMessage.findFirstOrThrow({ where: { ticketId: ticket.id, isInternal: true } });
  await assert.rejects(
    prisma.supportMessage.update({ where: { id: row.id }, data: { senderRole: 'BUYER' } }),
    'Database harus menolak catatan internal dari pembeli',
  );
});

test('balasan admin dan pembeli mengubah status dan memberi notifikasi', async () => {
  const ticket = await newTicket(u.buyer);
  const buyerBefore = await countNotifications(u.buyer, 'Balasan tiket bantuan');

  assert.equal((await api(u.agent, 'POST', `/admin/support/tickets/${ticket.id}/messages`, { message: 'Sedang kami cek ya.' })).status, 201);
  let view = await api(u.buyer, 'GET', `/support/tickets/${ticket.id}`);
  assert.equal(view.body.ticket.status, 'WAITING_CUSTOMER');
  assert.equal(view.body.ticket.messages.at(-1).senderRole, 'ADMIN');
  assert.equal(await countNotifications(u.buyer, 'Balasan tiket bantuan'), buyerBefore + 1);

  const ownerBefore = await countNotifications(u.owner, 'Balasan baru di tiket bantuan');
  assert.equal((await api(u.buyer, 'POST', `/support/tickets/${ticket.id}/messages`, { message: 'Baik, terima kasih.' })).status, 201);
  view = await api(u.buyer, 'GET', `/support/tickets/${ticket.id}`);
  assert.equal(view.body.ticket.status, 'OPEN');
  assert.equal(await countNotifications(u.owner, 'Balasan baru di tiket bantuan'), ownerBefore + 1);

  const adminView = await api(u.agent, 'GET', `/admin/support/tickets/${ticket.id}`);
  assert.ok(adminView.body.ticket.firstResponseAt);
});

test('perubahan status tercatat, dan tiket tertutup tidak bisa dibalas', async () => {
  const ticket = await newTicket(u.buyer2);
  const path = `/admin/support/tickets/${ticket.id}/status`;

  assert.equal((await api(u.buyer2, 'POST', `/support/tickets/${ticket.id}/confirm`)).status, 400);
  assert.equal((await api(u.lead, 'PATCH', path, { status: 'IN_PROGRESS' })).status, 200);
  assert.equal((await api(u.lead, 'PATCH', path, { status: 'IN_PROGRESS' })).status, 400);

  const resolved = await api(u.lead, 'PATCH', path, { status: 'RESOLVED' });
  assert.equal(resolved.status, 200);
  assert.ok(resolved.body.ticket.resolvedAt);

  const confirmed = await api(u.buyer2, 'POST', `/support/tickets/${ticket.id}/confirm`);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.ticket.status, 'CLOSED');
  assert.ok(confirmed.body.ticket.closedAt);

  assert.equal((await api(u.buyer2, 'POST', `/support/tickets/${ticket.id}/messages`, { message: 'masih error' })).status, 400);
  assert.equal((await api(u.agent, 'POST', `/admin/support/tickets/${ticket.id}/messages`, { message: 'tes' })).status, 400);
  assert.equal((await api(u.lead, 'PATCH', path, { status: 'RESOLVED' })).status, 400);

  const reopened = await api(u.lead, 'PATCH', path, { status: 'OPEN' });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.ticket.closedAt, null);
  assert.equal(reopened.body.ticket.resolvedAt, null);

  const events = await prisma.supportTicketEvent.findMany({ where: { ticketId: ticket.id }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(events.map((event) => event.newValue), ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'OPEN']);
  assert.ok(await countNotifications(u.buyer2, 'Status tiket bantuan berubah') >= 3);
});

test('tiket bisa ditugaskan hanya ke admin yang punya izin support', async () => {
  const ticket = await newTicket(u.buyer2);
  const path = `/admin/support/tickets/${ticket.id}/assign`;

  const assigned = await api(u.lead, 'PATCH', path, { adminId: u.agent.id });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.ticket.assignedAdmin.username, 'sup_agen');
  assert.ok(await countNotifications(u.agent, 'Tiket ditugaskan kepadamu') >= 1);

  assert.equal((await api(u.lead, 'PATCH', path, { adminId: u.noPerm.id })).status, 400);
  assert.equal((await api(u.lead, 'PATCH', path, { adminId: u.buyer.id })).status, 400);

  const mine = await api(u.agent, 'GET', '/admin/support/tickets?assigned=me');
  assert.ok(mine.body.tickets.some((item) => item.id === ticket.id));

  const released = await api(u.lead, 'PATCH', path, { adminId: null });
  assert.equal(released.body.ticket.assignedAdmin, null);
});

test('kategori dikelola sesuai izin, dan kategori nonaktif tidak bisa dipakai', async () => {
  const created = await api(u.lead, 'POST', '/admin/support/categories', { name: 'Tes Support', slug: 'tes-support-satu' });
  assert.equal(created.status, 201);
  assert.equal((await api(u.lead, 'POST', '/admin/support/categories', { name: 'Ganda', slug: 'tes-support-satu' })).status, 409);

  const id = created.body.category.id;
  assert.equal((await api(u.lead, 'PATCH', `/admin/support/categories/${id}`, { isActive: false })).status, 200);

  const buyerCategories = await api(u.buyer2, 'GET', '/support/categories');
  assert.ok(!buyerCategories.body.categories.some((item) => item.id === id));
  const inactive = await api(u.buyer2, 'POST', '/support/tickets', {
    categoryId: id, subject: 'Kategori mati', description: 'Kategori ini sudah dinonaktifkan.',
  });
  assert.equal(inactive.status, 400);
});

test('tiket bisa dimatikan lewat pengaturan', async () => {
  await prisma.systemSetting.updateMany({ where: { key: 'support.ticket.enabled' }, data: { value: false } });
  try {
    const result = await api(u.buyer2, 'POST', '/support/tickets', {
      categoryId: category.id, subject: 'Tiket dimatikan', description: 'Seharusnya ditolak karena dimatikan.',
    });
    assert.equal(result.status, 403);
  } finally {
    await prisma.systemSetting.updateMany({ where: { key: 'support.ticket.enabled' }, data: { value: true } });
  }
});

test('aktivitas penting tercatat di log aktivitas', async () => {
  const actions = await prisma.activityLog.findMany({
    where: { actor: { email: { endsWith: DOMAIN } }, action: { startsWith: 'support.' } },
    select: { action: true },
  });
  const kinds = new Set(actions.map((item) => item.action));
  for (const action of ['support.ticket.create', 'support.ticket.reply', 'support.ticket.internal_note',
    'support.ticket.status', 'support.ticket.assign', 'support.ticket.confirm', 'support.category.create']) {
    assert.ok(kinds.has(action), `${action} belum tercatat`);
  }
});

test('kategori transaksi wajib memilih pesanan milik sendiri', async () => {
  const orderCategory = await prisma.supportCategory.findFirstOrThrow({ where: { slug: 'pesanan' } });
  assert.equal(orderCategory.requiresOrder, true);
  const base = { categoryId: orderCategory.id, subject: 'Pesanan bermasalah', description: 'Pesanan saya belum diproses sejak tadi.' };

  assert.equal((await api(u.other, 'POST', '/support/tickets', base)).status, 400);
  const theirs = await createOrder(u.buyer);
  assert.equal((await api(u.other, 'POST', '/support/tickets', { ...base, orderNumber: theirs.orderNumber })).status, 400);
  const mine = await createOrder(u.other);
  assert.equal((await api(u.other, 'POST', '/support/tickets', { ...base, orderNumber: mine.orderNumber })).status, 201);

  const categories = await api(u.other, 'GET', '/support/categories');
  assert.equal(categories.body.categories.find((item) => item.slug === 'pesanan').requiresOrder, true);
  assert.equal(categories.body.categories.find((item) => item.slug === 'akun').requiresOrder, false);
});
