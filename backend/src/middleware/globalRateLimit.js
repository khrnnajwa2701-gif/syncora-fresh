import rateLimit from 'express-rate-limit';

// Pembatas umum untuk semua endpoint /api (per IP). Endpoint sensitif tetap punya batas sendiri yang lebih ketat.
export function createGlobalRateLimit(limitPerMinute) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: limitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    message: { message: 'Terlalu banyak permintaan. Coba lagi nanti.' },
  });
}