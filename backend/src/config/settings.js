export const settings = {
  appName: 'SYNCORA',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL,
};

if (!settings.databaseUrl) {
  throw new Error('DATABASE_URL belum diisi di backend/.env');
}
