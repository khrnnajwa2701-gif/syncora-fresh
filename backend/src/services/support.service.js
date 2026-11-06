import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { createNotification } from './notification.service.js';

const NOT_FOUND = 'Tiket tidak ditemukan';

export const STATUS_LABEL = {
  OPEN: 'Dibuka',
  IN_PROGRESS: 'Sedang ditangani',
  WAITING_CUSTOMER: 'Menunggu balasan pembeli',
  RESOLVED: 'Selesai',
  CLOSED: 'Ditutup',
};

// Perpindahan status yang diizinkan untuk admin. CLOSED hanya bisa dibuka kembali ke OPEN.
const ALLOWED_TRANSITIONS = {
  OPEN: ['IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['OPEN', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
  WAITING_CUSTOMER: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['OPEN', 'IN_PROGRESS', 'CLOSED'],
  CLOSED: ['OPEN'],
};

const ticketSummarySelect = {
  id: true,
  ticketNumber: true,
  subject: true,
  status: true,
  priority: true,
  createdAt: true,
  updatedAt: true,
  resolvedAt: true,
  closedAt: true,
  category: { select: { id: true, name: true } },
  order: { select: { orderNumber: true } },
};

export const attachmentSelect = { id: true, originalFilename: true, mimeType: true, fileSize: true, createdAt: true };

const staffWhere = {
  status: 'ACTIVE',
  OR: [
    { role: { name: 'OWNER' } },
    { role: { name: 'ADMIN' }, userPermissions: { some: { permission: { key: 'support.read' } } } },
  ],
};

function formatTicketNumber(sequence) {
  return `TKT-SYNC-${String(sequence).padStart(6, '0')}`;
}

async function isTicketEnabled() {
  const setting = await prisma.systemSetting.findUnique({ where: { key: 'support.ticket.enabled' } });
  return setting?.value !== false;
}

async function notifyStaff(client, title, message, { onlyUserId, excludeUserId } = {}) {
  const where = onlyUserId ? { ...staffWhere, id: onlyUserId } : staffWhere;
  const staff = await client.user.findMany({ where, select: { id: true } });
  const data = staff
    .filter((user) => user.id !== excludeUserId)
    .map((user) => ({ userId: user.id, title, message }));
  if (data.length > 0) {
    await client.notification.createMany({ data });
  }
}

async function lockTicket(tx, id, userId) {
  const rows = userId
    ? await tx.$queryRaw`
        SELECT id, user_id AS "userId", status::text AS status, priority::text AS priority,
               ticket_number AS "ticketNumber", assigned_admin_id AS "assignedAdminId"
        FROM support_tickets WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`
    : await tx.$queryRaw`
        SELECT id, user_id AS "userId", status::text AS status, priority::text AS priority,
               ticket_number AS "ticketNumber", assigned_admin_id AS "assignedAdminId"
        FROM support_tickets WHERE id = ${id}::uuid FOR UPDATE`;
  if (!rows[0]) {
    throw new AppError(404, NOT_FOUND);
  }
  return rows[0];
}

function addEvent(tx, ticketId, actorUserId, eventType, { oldValue = null, newValue = null, description = null } = {}) {
  return tx.supportTicketEvent.create({
    data: { ticketId, actorUserId, eventType, oldValue, newValue, description },
  });
}

function statusTimestamps(status) {
  const now = new Date();
  return {
    resolvedAt: status === 'RESOLVED' ? now : status === 'CLOSED' ? undefined : null,
    closedAt: status === 'CLOSED' ? now : null,
  };
}

// ---------- Kategori ----------

export function listCategories({ activeOnly }) {
  return prisma.supportCategory.findMany({
    where: activeOnly ? { isActive: true } : {},
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    select: activeOnly
      ? { id: true, name: true, slug: true, description: true, requiresOrder: true }
      : { id: true, name: true, slug: true, description: true, requiresOrder: true, isActive: true, sortOrder: true, _count: { select: { tickets: true } } },
  });
}

export async function createCategory(input) {
  try {
    return await prisma.supportCategory.create({ data: input });
  } catch (error) {
    if (error.code === 'P2002') throw new AppError(409, 'Slug kategori sudah dipakai');
    throw error;
  }
}

export async function updateCategory(id, input) {
  try {
    return await prisma.supportCategory.update({ where: { id }, data: input });
  } catch (error) {
    if (error.code === 'P2025') throw new AppError(404, 'Kategori tidak ditemukan');
    if (error.code === 'P2002') throw new AppError(409, 'Slug kategori sudah dipakai');
    throw error;
  }
}

// ---------- Pembeli ----------

export async function listMyTickets(userId, { page, limit, status }) {
  const where = { userId, ...(status ? { status } : {}) };
  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      select: ticketSummarySelect,
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.supportTicket.count({ where }),
  ]);
  return { tickets, pagination: { page, limit, total } };
}

export async function createTicket(user, { categoryId, subject, description, orderNumber }) {
  if (user.role.name !== 'BUYER') {
    throw new AppError(403, 'Tiket bantuan hanya untuk akun pembeli');
  }
  if (!(await isTicketEnabled())) {
    throw new AppError(403, 'Tiket bantuan sedang dinonaktifkan. Hubungi kami lewat WhatsApp resmi.');
  }

  const category = await prisma.supportCategory.findFirst({ where: { id: categoryId, isActive: true } });
  if (!category) {
    throw new AppError(400, 'Kategori tidak ditemukan');
  }

  let orderId = null;
  if (orderNumber) {
    const order = await prisma.order.findFirst({ where: { orderNumber, userId: user.id }, select: { id: true } });
    if (!order) {
      throw new AppError(400, 'Nomor pesanan tidak ditemukan di akunmu');
    }
    orderId = order.id;
  }
  if (category.requiresOrder && !orderId) {
    throw new AppError(400, 'Kategori ini wajib memilih pesanan yang bermasalah');
  }

  return prisma.$transaction(async (tx) => {
    const [{ seq: sequence }] = await tx.$queryRaw`
      SELECT nextval(pg_get_serial_sequence('support_tickets', 'ticket_sequence'))::int AS seq`;
    const ticket = await tx.supportTicket.create({
      data: {
        ticketSequence: sequence,
        ticketNumber: formatTicketNumber(sequence),
        userId: user.id,
        supportCategoryId: category.id,
        orderId,
        subject,
        description,
      },
      select: ticketSummarySelect,
    });
    await addEvent(tx, ticket.id, user.id, 'CREATED', { newValue: 'OPEN', description: 'Tiket dibuat' });
    await createNotification(tx, user.id, 'Tiket bantuan dibuat',
      `Tiket ${ticket.ticketNumber} sudah kami terima. Tim SYNCORA akan membalas secepatnya.`);
    await notifyStaff(tx, 'Tiket bantuan baru', `${ticket.ticketNumber}: ${subject}`);
    return ticket;
  });
}

export async function getMyTicket(userId, id) {
  const ticket = await prisma.supportTicket.findFirst({
    where: { id, userId },
    select: {
      ...ticketSummarySelect,
      description: true,
      attachments: { where: { messageId: null }, orderBy: { createdAt: 'asc' }, select: attachmentSelect },
      messages: {
        where: { isInternal: false },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, message: true, senderRole: true, createdAt: true,
          attachments: { orderBy: { createdAt: 'asc' }, select: attachmentSelect },
        },
      },
      events: {
        where: { eventType: { in: ['CREATED', 'STATUS_CHANGED', 'CONFIRMED'] } },
        orderBy: { createdAt: 'asc' },
        select: { eventType: true, oldValue: true, newValue: true, createdAt: true },
      },
    },
  });
  if (!ticket) {
    throw new AppError(404, NOT_FOUND);
  }
  return ticket;
}

export async function addBuyerMessage(user, id, { message }) {
  return prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, id, user.id);
    if (ticket.status === 'CLOSED') {
      throw new AppError(400, 'Tiket sudah ditutup. Buat tiket baru kalau masih ada kendala.');
    }

    const created = await tx.supportMessage.create({
      data: { ticketId: id, senderUserId: user.id, senderRole: 'BUYER', message },
      select: { id: true, message: true, senderRole: true, createdAt: true },
    });

    if (['WAITING_CUSTOMER', 'RESOLVED'].includes(ticket.status)) {
      await tx.supportTicket.update({ where: { id }, data: { status: 'OPEN', resolvedAt: null } });
      await addEvent(tx, id, user.id, 'STATUS_CHANGED', {
        oldValue: ticket.status, newValue: 'OPEN', description: 'Pembeli membalas',
      });
    } else {
      await tx.supportTicket.update({ where: { id }, data: { updatedAt: new Date() } });
    }

    await notifyStaff(tx, 'Balasan baru di tiket bantuan', `${ticket.ticketNumber} dibalas oleh pembeli`, {
      onlyUserId: ticket.assignedAdminId ?? undefined,
    });
    return created;
  });
}

export async function confirmResolved(user, id) {
  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, id, user.id);
    if (ticket.status !== 'RESOLVED') {
      throw new AppError(400, 'Tiket hanya bisa dikonfirmasi setelah ditandai selesai oleh tim kami');
    }
    await tx.supportTicket.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date() } });
    await addEvent(tx, id, user.id, 'CONFIRMED', {
      oldValue: 'RESOLVED', newValue: 'CLOSED', description: 'Pembeli mengonfirmasi masalah selesai',
    });
    await notifyStaff(tx, 'Tiket dikonfirmasi selesai', `${ticket.ticketNumber} ditutup oleh pembeli`, {
      onlyUserId: ticket.assignedAdminId ?? undefined,
    });
  });
  return getMyTicket(user.id, id);
}

// ---------- Admin dan Owner ----------

export async function listAdminTickets(staffUserId, { page, limit, status, categoryId, q, assigned }) {
  const where = {};
  if (status) where.status = status;
  if (categoryId) where.supportCategoryId = categoryId;
  if (q) {
    where.OR = [
      { ticketNumber: { contains: q, mode: 'insensitive' } },
      { subject: { contains: q, mode: 'insensitive' } },
    ];
  }
  if (assigned === 'me') where.assignedAdminId = staffUserId;
  if (assigned === 'none') where.assignedAdminId = null;

  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      select: {
        ...ticketSummarySelect,
        user: { select: { id: true, username: true } },
        assignedAdmin: { select: { id: true, username: true } },
      },
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.supportTicket.count({ where }),
  ]);
  return { tickets, pagination: { page, limit, total } };
}

export async function getAdminTicket(id, { canSeeInternal }) {
  const ticket = await prisma.supportTicket.findUnique({
    where: { id },
    select: {
      ...ticketSummarySelect,
      description: true,
      user: { select: { id: true, username: true, email: true, phone: true } },
      assignedAdmin: { select: { id: true, username: true } },
      attachments: { where: { messageId: null }, orderBy: { createdAt: 'asc' }, select: attachmentSelect },
      messages: {
        where: canSeeInternal ? {} : { isInternal: false },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, message: true, senderRole: true, isInternal: true, createdAt: true,
          sender: { select: { id: true, username: true } },
          attachments: { orderBy: { createdAt: 'asc' }, select: attachmentSelect },
        },
      },
      events: {
        where: canSeeInternal ? {} : { eventType: { not: 'INTERNAL_NOTE' } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, eventType: true, oldValue: true, newValue: true, description: true, createdAt: true,
          actor: { select: { username: true } },
        },
      },
    },
  });
  if (!ticket) {
    throw new AppError(404, NOT_FOUND);
  }
  const firstReply = ticket.messages.find((item) => item.senderRole !== 'BUYER' && !item.isInternal);
  return { ...ticket, firstResponseAt: firstReply?.createdAt ?? null };
}

export async function addStaffMessage(staff, id, { message }, { internal }) {
  return prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, id);
    if (!internal && ticket.status === 'CLOSED') {
      throw new AppError(400, 'Tiket sudah ditutup. Buka kembali dulu sebelum membalas.');
    }

    const created = await tx.supportMessage.create({
      data: { ticketId: id, senderUserId: staff.id, senderRole: staff.role.name, message, isInternal: internal },
      select: { id: true, message: true, senderRole: true, isInternal: true, createdAt: true },
    });

    if (internal) {
      await addEvent(tx, id, staff.id, 'INTERNAL_NOTE', { description: 'Catatan internal ditambahkan' });
      return created;
    }

    if (['OPEN', 'IN_PROGRESS'].includes(ticket.status)) {
      await tx.supportTicket.update({ where: { id }, data: { status: 'WAITING_CUSTOMER' } });
      await addEvent(tx, id, staff.id, 'STATUS_CHANGED', {
        oldValue: ticket.status, newValue: 'WAITING_CUSTOMER', description: 'Admin membalas',
      });
    } else {
      await tx.supportTicket.update({ where: { id }, data: { updatedAt: new Date() } });
    }
    await createNotification(tx, ticket.userId, 'Balasan tiket bantuan',
      `Tim SYNCORA membalas tiket ${ticket.ticketNumber}.`);
    return created;
  });
}

export async function updateStatus(staff, id, { status }) {
  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, id);
    if (ticket.status === status) {
      throw new AppError(400, `Status tiket sudah ${STATUS_LABEL[status]}`);
    }
    if (!ALLOWED_TRANSITIONS[ticket.status].includes(status)) {
      throw new AppError(400, `Status tidak bisa diubah dari ${STATUS_LABEL[ticket.status]} ke ${STATUS_LABEL[status]}`);
    }
    await tx.supportTicket.update({ where: { id }, data: { status, ...statusTimestamps(status) } });
    await addEvent(tx, id, staff.id, 'STATUS_CHANGED', { oldValue: ticket.status, newValue: status });
    await createNotification(tx, ticket.userId, 'Status tiket bantuan berubah',
      `Status tiket ${ticket.ticketNumber}: ${STATUS_LABEL[status]}.`);
  });
}

export async function updatePriority(staff, id, { priority }) {
  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, id);
    if (ticket.priority === priority) return;
    await tx.supportTicket.update({ where: { id }, data: { priority } });
    await addEvent(tx, id, staff.id, 'PRIORITY_CHANGED', { oldValue: ticket.priority, newValue: priority });
  });
}

export function listAssignees() {
  return prisma.user.findMany({
    where: staffWhere,
    select: { id: true, username: true, role: { select: { name: true } } },
    orderBy: { username: 'asc' },
  });
}

export async function assignTicket(staff, id, { adminId }) {
  let assignee = null;
  if (adminId) {
    assignee = await prisma.user.findFirst({ where: { ...staffWhere, id: adminId }, select: { id: true, username: true } });
    if (!assignee) {
      throw new AppError(400, 'Admin tujuan tidak ditemukan atau tidak punya izin support.read');
    }
  }

  await prisma.$transaction(async (tx) => {
    const ticket = await lockTicket(tx, id);
    if ((ticket.assignedAdminId ?? null) === (assignee?.id ?? null)) return;

    const previous = ticket.assignedAdminId
      ? await tx.user.findUnique({ where: { id: ticket.assignedAdminId }, select: { username: true } })
      : null;
    await tx.supportTicket.update({ where: { id }, data: { assignedAdminId: assignee?.id ?? null } });
    await addEvent(tx, id, staff.id, 'ASSIGNED', {
      oldValue: previous?.username ?? null,
      newValue: assignee?.username ?? null,
      description: assignee ? `Ditugaskan ke ${assignee.username}` : 'Penugasan dilepas',
    });
    if (assignee && assignee.id !== staff.id) {
      await createNotification(tx, assignee.id, 'Tiket ditugaskan kepadamu', `${ticket.ticketNumber} perlu kamu tangani.`);
    }
  });
}
