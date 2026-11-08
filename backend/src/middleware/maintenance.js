import { prisma } from '../config/database.js';
import { authenticate } from './auth.js';

const CACHE_MS = 10_000;
const DEFAULT_MESSAGE = 'SYNCORA sedang dalam perawatan. Silakan kembali beberapa saat lagi.';

// Tetap terbuka saat maintenance: cek kesehatan, login, pengaturan publik, dan panel admin.
// Webhook pembayaran dan provider dipasang sebelum middleware ini, jadi tetap diproses.
const ALWAYS_OPEN = [/^\/health$/, /^\/auth\//, /^\/public\/settings$/, /^\/admin(\/|$)/];

let cache = { expires: 0, state: { enabled: false, message: '' } };

export function clearMaintenanceCache() {
  cache = { expires: 0, state: cache.state };
}

async function readState() {
  if (Date.now() < cache.expires) return cache.state;
  const rows = await prisma.systemSetting.findMany({
    where: { key: { in: ['maintenance.enabled', 'maintenance.message'] } },
  });
  const values = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  const state = {
    enabled: values['maintenance.enabled'] === true,
    message: typeof values['maintenance.message'] === 'string' ? values['maintenance.message'] : '',
  };
  cache = { expires: Date.now() + CACHE_MS, state };
  return state;
}

export async function maintenanceGuard(req, res, next) {
  if (ALWAYS_OPEN.some((pattern) => pattern.test(req.path))) {
    next();
    return;
  }
  const state = await readState();
  if (!state.enabled) {
    next();
    return;
  }

  try {
    await authenticate(req, res, () => {});
  } catch {
    // Bukan pengguna yang sedang login. Tetap diblokir di bawah.
  }
  if (req.user && ['OWNER', 'ADMIN'].includes(req.user.role.name)) {
    next();
    return;
  }

  res.set('Retry-After', '300');
  res.status(503).json({ message: state.message || DEFAULT_MESSAGE, maintenance: true });
}
