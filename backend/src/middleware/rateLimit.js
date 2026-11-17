import rateLimit from 'express-rate-limit';

// Batas permintaan global per IP untuk semua endpoint /api. Disimpan di memori proses,
// sama seperti batas login. Di belakang Nginx, TRUST_PROXY harus diisi supaya IP-nya benar.
export function createApiLimiter({ windowMs = 60 * 1000, limit = 600 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    message: { message: 'Terlalu banyak permintaan. Coba lagi nanti.' },
  });
}
