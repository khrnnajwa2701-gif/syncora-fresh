function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} belum diisi di backend/.env`);
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
// 'off' = Digiflazz tidak dipakai sama sekali (misalnya hanya memakai Melo).
const digiflazzMode = process.env.DIGIFLAZZ_MODE ?? 'mock';

export const settings = {
  appName: 'SYNCORA',
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST || undefined,
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  sessionCookieName: 'syncora_session',
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  // Batas permintaan per IP per menit untuk seluruh /api. 0 = nonaktif (default di luar production).
  globalRateLimitPerMinute: Number(process.env.GLOBAL_RATE_LIMIT_PER_MINUTE ?? (nodeEnv === 'production' ? 600 : 0)),
  appUrl: process.env.APP_URL ?? process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  email: {
    mode: process.env.EMAIL_MODE ?? 'mock',
    resendApiKey: process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM ?? 'SYNCORA <noreply@syncora.web.id>',
  },
  digiflazz: {
    mode: digiflazzMode,
    baseUrl: process.env.DIGIFLAZZ_BASE_URL ?? 'https://api.digiflazz.com',
    username: process.env.DIGIFLAZZ_USERNAME,
    apiKey: process.env.DIGIFLAZZ_API_KEY,
    webhookSecret: digiflazzMode === 'off' ? process.env.DIGIFLAZZ_WEBHOOK_SECRET : required('DIGIFLAZZ_WEBHOOK_SECRET'),
    lowBalance: Number(process.env.DIGIFLAZZ_LOW_BALANCE ?? 100000),
  },
  melo: {
    mode: process.env.MELO_MODE ?? 'mock',
    baseUrl: process.env.MELO_BASE_URL ?? 'https://api.melostore.id/api/v1/h2h',
    apiKey: process.env.MELO_API_KEY,
    secretKey: process.env.MELO_SECRET_KEY,
    webhookSecret: process.env.MELO_WEBHOOK_SECRET,
    lowBalance: Number(process.env.MELO_LOW_BALANCE ?? 100000),
  },
  npay: {
    mode: process.env.NPAY_MODE ?? 'mock',
    baseUrl: process.env.NPAY_BASE_URL ?? 'https://npay.nidalop.my.id',
    licenseKey: process.env.NPAY_LICENSE_KEY,
    webhookSecret: required('NPAY_WEBHOOK_SECRET'),
    qrisId: process.env.NPAY_QRIS_ID,
    sumber: 'syncora',
  },
};

if (!Number.isInteger(settings.globalRateLimitPerMinute) || settings.globalRateLimitPerMinute < 0) {
  throw new Error('GLOBAL_RATE_LIMIT_PER_MINUTE harus bilangan bulat 0 atau lebih');
}

if (settings.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET minimal 32 karakter');
}

if (!['mock', 'live'].includes(settings.npay.mode)) {
  throw new Error('NPAY_MODE harus mock atau live');
}
if (settings.npay.mode === 'live' && (!settings.npay.licenseKey || !settings.npay.qrisId)) {
  throw new Error('NPAY_LICENSE_KEY dan NPAY_QRIS_ID wajib diisi untuk mode live');
}
if (settings.isProduction && settings.npay.mode === 'mock') {
  throw new Error('Mode mock NPay tidak boleh dipakai di production');
}

if (!['mock', 'testing', 'live', 'off'].includes(settings.digiflazz.mode)) {
  throw new Error('DIGIFLAZZ_MODE harus mock, testing, live, atau off');
}
if (!['mock', 'off'].includes(settings.digiflazz.mode) && (!settings.digiflazz.username || !settings.digiflazz.apiKey)) {
  throw new Error('DIGIFLAZZ_USERNAME dan DIGIFLAZZ_API_KEY wajib diisi');
}
if (settings.isProduction && settings.digiflazz.mode === 'mock') {
  throw new Error('Mode mock Digiflazz tidak boleh dipakai di production (pakai DIGIFLAZZ_MODE=off kalau tidak dipakai)');
}

// Melo bersifat tambahan. Mode mock tetap diizinkan: pesanan hanya dikirim lewat Melo
// jika modenya live, atau jika pembayaran juga bukan sungguhan (lihat fulfillment.service.js).
if (!['mock', 'sandbox', 'live'].includes(settings.melo.mode)) {
  throw new Error('MELO_MODE harus mock, sandbox, atau live');
}
if (
  settings.melo.mode !== 'mock' &&
  (!settings.melo.apiKey || !settings.melo.secretKey || !settings.melo.webhookSecret)
) {
  throw new Error('MELO_API_KEY, MELO_SECRET_KEY, dan MELO_WEBHOOK_SECRET wajib diisi');
}


if (settings.npay.mode === 'live' && !['live', 'off'].includes(settings.digiflazz.mode)) {
  throw new Error('NPAY_MODE=live wajib memakai DIGIFLAZZ_MODE=live (atau off jika tidak dipakai), supaya pembayaran sungguhan tidak mendapat pengiriman simulasi');
}
if (settings.digiflazz.mode === 'live' && settings.npay.mode !== 'live') {
  throw new Error('DIGIFLAZZ_MODE=live wajib memakai NPAY_MODE=live, supaya pembayaran simulasi tidak memicu pengiriman sungguhan');
}
if (settings.isProduction && !['live', 'off'].includes(settings.digiflazz.mode)) {
  throw new Error('Production wajib memakai DIGIFLAZZ_MODE=live (atau off jika tidak dipakai)');
}

// Melo: sama seperti Digiflazz, mode live hanya boleh bersama pembayaran sungguhan.
// Mode mock/sandbox Melo di server dengan pembayaran sungguhan tidak pernah menerima pesanan
// (lihat fulfillment.service.js), jadi tidak berbahaya.
if (settings.melo.mode === 'live' && settings.npay.mode !== 'live') {
  throw new Error('MELO_MODE=live wajib memakai NPAY_MODE=live, supaya pembayaran simulasi tidak memicu pengiriman sungguhan');
}
if (settings.isProduction && settings.melo.mode === 'sandbox') {
  throw new Error('MELO_MODE=sandbox tidak boleh dipakai di production (pakai live, atau mock jika Melo tidak dipakai)');
}

if (!['mock', 'live'].includes(settings.email.mode)) {
  throw new Error('EMAIL_MODE harus mock atau live');
}
if (settings.email.mode === 'live' && !settings.email.resendApiKey) {
  throw new Error('RESEND_API_KEY wajib diisi untuk EMAIL_MODE=live');
}
if (settings.isProduction && settings.email.mode !== 'live') {
  throw new Error('Production wajib memakai EMAIL_MODE=live');
}
