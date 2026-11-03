import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { settings } from './config/settings.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './routes/auth.routes.js';
import { adminCategoryRouter, publicCategoryRouter } from './routes/category.routes.js';

export const app = express();

app.use(helmet());
app.use(cors({ origin: settings.corsOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: settings.appName,
    environment: settings.nodeEnv,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/categories', publicCategoryRouter);
app.use('/api/admin/categories', adminCategoryRouter);

app.use(notFoundHandler);
app.use(errorHandler);


