import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { countOnline, touch } from '../services/presence.service.js';

export const homeRouter = Router();

const CACHE_MS = 30 * 1000;
let statsCache = { at: 0, value: null };

function maskName(username) {
  return username.length <= 2 ? `${username[0]}*` : `${username.slice(0, 2)}${'*'.repeat(username.length - 2)}`;
}

async function loadStats() {
  if (statsCache.value && Date.now() - statsCache.at < CACHE_MS) return statsCache.value;
  const approved = { status: 'APPROVED' };
  const [registeredUsers, successfulOrders, reviewCount, rating] = await Promise.all([
    prisma.user.count({ where: { status: 'ACTIVE', role: { name: { notIn: ['OWNER', 'ADMIN', 'owner', 'admin'] } } } }),
    prisma.order.count({ where: { orderStatus: 'SUCCESS' } }),
    prisma.review.count({ where: approved }),
    prisma.review.aggregate({ where: approved, _avg: { rating: true } }),
  ]);
  statsCache = {
    at: Date.now(),
    value: { registeredUsers, successfulOrders, reviewCount, averageRating: rating._avg.rating },
  };
  return statsCache.value;
}

// Angka asli dari database. "Online" dihitung dari pengguna login yang aktif dalam 5 menit terakhir.
homeRouter.get('/stats', async (req, res) => {
  res.json({ stats: { ...(await loadStats()), onlineNow: countOnline() } });
});

// Hanya ulasan yang sudah disetujui admin dan punya komentar.
homeRouter.get('/reviews', async (req, res) => {
  const rows = await prisma.review.findMany({
    where: { status: 'APPROVED', comment: { not: null }, product: { isActive: true } },
    orderBy: { createdAt: 'desc' },
    take: 6,
    select: {
      id: true,
      rating: true,
      comment: true,
      createdAt: true,
      user: { select: { username: true } },
      product: { select: { name: true } },
    },
  });
  res.json({
    reviews: rows
      .filter((row) => row.comment && row.comment.trim())
      .map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        createdAt: row.createdAt,
        name: maskName(row.user.username),
        productName: row.product.name,
      })),
  });
});

// Denyut dari browser pengguna yang sedang login (dipanggil berkala oleh dashboard akun).
homeRouter.get('/ping', authenticate, (req, res) => {
  touch(req.user.id);
  res.json({ ok: true });
});
