import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { settings } from './config/settings.js';

export const app = express();

app.use(helmet());
app.use(cors({ origin: settings.corsOrigin }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: settings.appName,
    environment: settings.nodeEnv,
  });
});

app.use((req, res) => {
  res.status(404).json({ message: 'Alamat tidak ditemukan' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Terjadi kesalahan pada server' });
});
