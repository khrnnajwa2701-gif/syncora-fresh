import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { app } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';
import { MAX_FILE_SIZE, UPLOAD_DIR } from '../src/services/supportAttachment.service.js';
import { hashPassword } from '../src/utils/password.js';
import { signSessionToken } from '../src/utils/token.js';

const DOMAIN = '@lampiran-test.invalid';
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 3)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(64, 1)]);
let server;
let baseUrl;
let category;
const u = {};

assert.ok(new URL(settings.databaseUrl).pathname.endsWith('_test'), 'Tes hanya boleh di database tes');

async function cleanup() {
  const byUser = { user: { email: { endsWith: DOMAIN } } };
  const files = await prisma.supportAttachment.findMany({ where: { ticket: byUser }, select: { storageKey: true } });
  await Promise.all(files.map((file) => unlink(join(UPLOAD_DIR, file.storageKey)).catch(() => {})));
  await prisma.supportTicket.deleteMany({ where: byUser });
  await prisma.activityLog.deleteMany({ where: { actor: { email: { endsWith: DOMAIN } } } });
  await prisma.wallet.deleteMany({ where: byUser });
  await prisma.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

async function createUser(name, roleName, permissionKeys = []) {
  const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  const permissions = await prisma.permission.findMany({ where: { key: { in: permissionKeys } } });
  const user = await prisma.user.create({
    data: {
      username: name,
      email: `${name}${DOMAIN}`,
      passwordHash: await hashPassword('password-lampiran-123'),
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

async function upload(user, path, buffer, type, name = 'bukti.png') {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method: 'POST',
    headers: {
      ...(type ? { 'Content-Type': type } : {}),
      'X-File-Name': encodeURIComponent(name),
      ...(user ? { Cookie: user.cookie } : {}),
    },
    body: buffer,
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

function download(user, path) {
  return fetch(`${baseUrl}/api${path}`, { headers: user ? { Cookie: user.cookie } : {} });
}

async function newTicket(user) {
  const result = await api(user, 'POST', '/support/tickets', {
    categoryId: category.id, subject: 'Bukti pembayaran', description: 'Saya lampirkan bukti pembayaran.',
  });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body.ticket;
}

before(async () => {
  await cleanup();
  u.buyer = await createUser('lmp_buyer', 'BUYER');
  u.other = await createUser('lmp_lain', 'BUYER');
  u.agent = await createUser('lmp_agen', 'ADMIN', ['support.read', 'support.reply']);
  u.lead = await createUser('lmp_lead', 'ADMIN', ['support.read', 'support.reply', 'support.internal_note', 'support.update_status']);
  u.noPerm = await createUser('lmp_tanpa', 'ADMIN', ['order.read']);
  category = await prisma.supportCategory.findFirstOrThrow({ where: { slug: 'kendala-teknis' } });
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await cleanup();
  server.close();
  await prisma.$disconnect();
});

test('pembeli mengunggah gambar dan hanya pihak berhak yang bisa membukanya', async () => {
  const ticket = await newTicket(u.buyer);
  const uploaded = await upload(u.buyer, `/support/tickets/${ticket.id}/attachments`, PNG, 'image/png', 'bukti bayar.png');
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body));
  assert.equal(uploaded.body.attachment.originalFilename, 'bukti bayar.png');
  const id = uploaded.body.attachment.id;

  const own = await download(u.buyer, `/support/attachments/${id}`);
  assert.equal(own.status, 200);
  assert.equal(own.headers.get('content-type'), 'image/png');
  assert.equal(own.headers.get('cache-control'), 'private, no-store');
  assert.equal(own.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(Buffer.from(await own.arrayBuffer()).equals(PNG));

  assert.equal((await download(u.other, `/support/attachments/${id}`)).status, 404);
  assert.equal((await download(null, `/support/attachments/${id}`)).status, 401);
  assert.equal((await download(u.noPerm, `/admin/support/attachments/${id}`)).status, 403);
  assert.equal((await download(u.agent, `/admin/support/attachments/${id}`)).status, 200);
  assert.equal((await upload(u.other, `/support/tickets/${ticket.id}/attachments`, PNG, 'image/png')).status, 404);

  const view = await api(u.buyer, 'GET', `/support/tickets/${ticket.id}`);
  assert.deepEqual(view.body.ticket.attachments.map((item) => item.id), [id]);
});

test('jenis dan ukuran file divalidasi dari isinya', async () => {
  const ticket = await newTicket(u.buyer);
  const path = `/support/tickets/${ticket.id}/attachments`;

  assert.equal((await upload(u.buyer, path, JPEG, 'image/jpeg', 'foto.jpg')).status, 201);
  assert.equal((await upload(u.buyer, path, WEBP, 'image/webp', 'foto.webp')).status, 201);
  assert.equal((await upload(u.buyer, path, Buffer.from('<script>alert(1)</script>'), 'image/png')).status, 400);
  assert.equal((await upload(u.buyer, path, JPEG, 'image/png')).status, 400);
  assert.equal((await upload(u.buyer, path, Buffer.from('<svg></svg>'), 'image/svg+xml', 'x.svg')).status, 400);
  assert.equal((await upload(u.buyer, path, Buffer.alloc(0), 'image/png')).status, 400);
  assert.equal((await upload(u.buyer, path, Buffer.concat([PNG, Buffer.alloc(MAX_FILE_SIZE)]), 'image/png')).status, 413);
});

test('nama file dibersihkan dan file disimpan dengan nama acak di luar folder publik', async () => {
  const ticket = await newTicket(u.buyer);
  const uploaded = await upload(u.buyer, `/support/tickets/${ticket.id}/attachments`, PNG, 'image/png', '../../etc/passwd.png');
  assert.equal(uploaded.status, 201);
  assert.equal(uploaded.body.attachment.originalFilename, 'passwd.png');

  const row = await prisma.supportAttachment.findUniqueOrThrow({ where: { id: uploaded.body.attachment.id } });
  assert.match(row.storageKey, /^[0-9a-f-]{36}$/);
  await access(join(UPLOAD_DIR, row.storageKey));
  assert.ok(!UPLOAD_DIR.includes('frontend') && !UPLOAD_DIR.includes('/var/www'));
});

test('lampiran pada catatan internal tidak bisa dibuka pembeli', async () => {
  const ticket = await newTicket(u.buyer);
  const note = await api(u.lead, 'POST', `/admin/support/tickets/${ticket.id}/notes`, { message: 'Cek mutasi QRIS ini' });
  assert.equal(note.status, 201);

  const uploaded = await upload(u.lead, `/admin/support/tickets/${ticket.id}/attachments?messageId=${note.body.message.id}`, PNG, 'image/png', 'mutasi.png');
  assert.equal(uploaded.status, 201);
  const id = uploaded.body.attachment.id;

  assert.equal((await download(u.buyer, `/support/attachments/${id}`)).status, 404);
  assert.equal((await download(u.agent, `/admin/support/attachments/${id}`)).status, 404);
  assert.equal((await download(u.lead, `/admin/support/attachments/${id}`)).status, 200);

  const buyerView = await api(u.buyer, 'GET', `/support/tickets/${ticket.id}`);
  assert.ok(!JSON.stringify(buyerView.body).includes(id));
  const leadView = await api(u.lead, 'GET', `/admin/support/tickets/${ticket.id}`);
  assert.ok(leadView.body.ticket.messages.some((item) => item.attachments.some((file) => file.id === id)));
});

test('batas jumlah lampiran dan kepemilikan pesan diperiksa', async () => {
  const ticket = await newTicket(u.buyer);
  const reply = await api(u.agent, 'POST', `/admin/support/tickets/${ticket.id}/messages`, { message: 'Kirim buktinya ya' });
  const path = `/admin/support/tickets/${ticket.id}/attachments`;

  assert.equal((await upload(u.agent, path, PNG, 'image/png')).status, 400);
  assert.equal((await upload(u.lead, `${path}?messageId=${reply.body.message.id}`, PNG, 'image/png')).status, 400);

  for (let i = 0; i < 3; i += 1) {
    assert.equal((await upload(u.agent, `${path}?messageId=${reply.body.message.id}`, PNG, 'image/png')).status, 201);
  }
  assert.equal((await upload(u.agent, `${path}?messageId=${reply.body.message.id}`, PNG, 'image/png')).status, 400);
});

test('tiket tertutup tidak bisa ditambah lampiran oleh pembeli', async () => {
  const ticket = await newTicket(u.buyer);
  assert.equal((await api(u.lead, 'PATCH', `/admin/support/tickets/${ticket.id}/status`, { status: 'CLOSED' })).status, 200);
  assert.equal((await upload(u.buyer, `/support/tickets/${ticket.id}/attachments`, PNG, 'image/png')).status, 400);
  assert.equal(await prisma.supportAttachment.count({ where: { ticketId: ticket.id } }), 0);
});

test('unggahan lampiran tercatat di log aktivitas', async () => {
  const count = await prisma.activityLog.count({
    where: { action: 'support.attachment.upload', actor: { email: { endsWith: DOMAIN } } },
  });
  assert.ok(count >= 3);
});
