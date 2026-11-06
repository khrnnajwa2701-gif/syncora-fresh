import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { attachmentSelect } from './support.service.js';

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_FILE_SIZE = 2 * 1024 * 1024;
export const MAX_PER_MESSAGE = 3;
export const MAX_PER_TICKET = 30;

// Disimpan di luar folder web publik. Nama file di disk selalu acak, bukan nama dari pengguna.
export const UPLOAD_DIR = process.env.UPLOAD_DIR
  || fileURLToPath(new URL('../../storage/support/', import.meta.url));

const NOT_FOUND = 'Lampiran tidak ditemukan';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Jenis file ditentukan dari isi file, bukan dari nama atau header yang dikirim.
export function detectImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

export function cleanFilename(raw) {
  let name = 'lampiran';
  if (raw) {
    try {
      name = decodeURIComponent(String(raw));
    } catch {
      name = String(raw);
    }
  }
  name = name.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f"<>:|?*]/g, '_').trim().slice(0, 200);
  return name && name !== '.' && name !== '..' ? name : 'lampiran';
}

function storagePath(storageKey) {
  if (!/^[0-9a-f-]{36}$/.test(storageKey)) {
    throw new AppError(404, NOT_FOUND);
  }
  return join(UPLOAD_DIR, storageKey);
}

async function lockTicket(tx, ticketId, userId) {
  const rows = userId
    ? await tx.$queryRaw`SELECT id, status::text AS status FROM support_tickets
        WHERE id = ${ticketId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`
    : await tx.$queryRaw`SELECT id, status::text AS status FROM support_tickets
        WHERE id = ${ticketId}::uuid FOR UPDATE`;
  if (!rows[0]) {
    throw new AppError(404, 'Tiket tidak ditemukan');
  }
  return rows[0];
}

export async function saveAttachment({ uploader, ticketId, messageId, declaredType, buffer, filename, scope }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || !ALLOWED_TYPES.includes(declaredType)) {
    throw new AppError(400, 'File harus gambar JPG, PNG, atau WEBP');
  }
  if (buffer.length > MAX_FILE_SIZE) {
    throw new AppError(413, 'Ukuran file maksimal 2 MB');
  }
  const mimeType = detectImageType(buffer);
  if (mimeType !== declaredType) {
    throw new AppError(400, 'Isi file bukan gambar JPG, PNG, atau WEBP yang valid');
  }
  if (scope === 'staff' && !messageId) {
    throw new AppError(400, 'Lampiran admin harus menempel pada pesan');
  }

  const storageKey = randomUUID();
  const path = storagePath(storageKey);
  await mkdir(UPLOAD_DIR, { recursive: true, mode: 0o700 });
  await writeFile(path, buffer, { flag: 'wx', mode: 0o600 });

  try {
    return await prisma.$transaction(async (tx) => {
      const ticket = await lockTicket(tx, ticketId, scope === 'buyer' ? uploader.id : undefined);
      if (scope === 'buyer' && ticket.status === 'CLOSED') {
        throw new AppError(400, 'Tiket sudah ditutup');
      }

      if (messageId) {
        const message = await tx.supportMessage.findFirst({
          where: { id: messageId, ticketId, senderUserId: uploader.id },
          select: { id: true },
        });
        if (!message) {
          throw new AppError(400, 'Pesan untuk lampiran tidak ditemukan');
        }
      }
      const sameGroup = await tx.supportAttachment.count({ where: { ticketId, messageId: messageId ?? null } });
      if (sameGroup >= MAX_PER_MESSAGE) {
        throw new AppError(400, `Maksimal ${MAX_PER_MESSAGE} lampiran per pesan`);
      }
      if (await tx.supportAttachment.count({ where: { ticketId } }) >= MAX_PER_TICKET) {
        throw new AppError(400, `Maksimal ${MAX_PER_TICKET} lampiran per tiket`);
      }

      return tx.supportAttachment.create({
        data: {
          ticketId,
          messageId: messageId ?? null,
          uploadedById: uploader.id,
          originalFilename: cleanFilename(filename),
          storageKey,
          mimeType,
          fileSize: buffer.length,
        },
        select: attachmentSelect,
      });
    });
  } catch (error) {
    await unlink(path).catch(() => {});
    throw error;
  }
}

export async function readAttachment(id, { userId, staff, canSeeInternal = false }) {
  const attachment = await prisma.supportAttachment.findUnique({
    where: { id },
    select: {
      originalFilename: true,
      mimeType: true,
      storageKey: true,
      ticket: { select: { userId: true } },
      message: { select: { isInternal: true } },
    },
  });
  if (!attachment) {
    throw new AppError(404, NOT_FOUND);
  }
  if (!staff && attachment.ticket.userId !== userId) {
    throw new AppError(404, NOT_FOUND);
  }
  if (attachment.message?.isInternal && !(staff && canSeeInternal)) {
    throw new AppError(404, NOT_FOUND);
  }

  let data;
  try {
    data = await readFile(storagePath(attachment.storageKey));
  } catch {
    throw new AppError(404, NOT_FOUND);
  }
  return { attachment, data };
}
