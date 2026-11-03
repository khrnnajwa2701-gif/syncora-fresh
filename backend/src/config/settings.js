function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} belum diisi di backend/.env`);
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';

export const settings = {
  appName: 'SYNCORA',
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  sessionCookieName: 'syncora_session',
};

if (settings.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET minimal 32 karakter');
}
