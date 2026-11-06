import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../config/database.js';
import { settings } from '../config/settings.js';
import { sendEmail } from '../integrations/email.js';
import { AppError } from '../utils/AppError.js';
import { hashPassword } from '../utils/password.js';

const TOKEN_TTL_MS = 30 * 60 * 1000;
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const INVALID_LINK = 'Link reset tidak valid atau sudah kedaluwarsa. Minta link baru.';

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function requestPasswordReset({ email }) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, status: true },
  });
  if (!user || user.status !== 'ACTIVE') {
    return;
  }

  const token = randomBytes(32).toString('hex');
  const now = new Date();

  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({
      where: { expiresAt: { lt: new Date(now.getTime() - RETENTION_MS) } },
    }),
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + TOKEN_TTL_MS),
      },
    }),
  ]);

  const link = `${settings.appUrl}/reset-password#token=${token}`;
  await sendEmail({
    to: user.email,
    subject: `Reset password ${settings.appName}`,
    text: `Buka link ini untuk membuat password baru: ${link}\n\nLink berlaku 30 menit dan hanya bisa dipakai sekali. Abaikan email ini kalau kamu tidak memintanya.`,
    html: `<p>Klik tombol di bawah untuk membuat password baru.</p><p><a href="${link}">Buat password baru</a></p><p>Link berlaku 30 menit dan hanya bisa dipakai sekali. Abaikan email ini kalau kamu tidak memintanya.</p>`,
  });
}

export async function resetPassword({ token, newPassword }) {
  const tokenHash = hashToken(token);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: { select: { id: true, status: true } } },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date() || record.user.status !== 'ACTIVE') {
    throw new AppError(400, INVALID_LINK);
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    const now = new Date();
    const claimed = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new AppError(400, INVALID_LINK);
    }
    await tx.user.update({
      where: { id: record.user.id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: record.user.id, usedAt: null },
      data: { usedAt: now },
    });
  });
}
