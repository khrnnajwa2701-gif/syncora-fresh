import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { settings } from './config/settings.js';
import { openapi } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createGlobalRateLimit } from './middleware/globalRateLimit.js';
import { maintenanceGuard } from './middleware/maintenance.js';
import { createApiLimiter } from './middleware/rateLimit.js';
import { adminRouter } from './routes/admin.routes.js';
import { adminPaymentRouter } from './routes/payment.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { adminSettingsRouter, publicRouter } from './routes/public.routes.js';
import { adminReviewRouter, notificationRouter, reportRouter, reviewRouter } from './routes/engagement.routes.js';
import { adminOrderRouter, orderRouter } from './routes/order.routes.js';
import { adminRefundRouter } from './routes/refund.routes.js';
import { providerRouter } from './routes/provider.routes.js';
import './services/fulfillment.service.js';
import { adminVoucherRouter, voucherRouter } from './routes/voucher.routes.js';
import { walletRouter } from './routes/wallet.routes.js';
import { webhookRouter } from './routes/webhook.routes.js';
import { adminSupportRouter, supportRouter } from './routes/support.routes.js';
import { adminFaqRouter, faqRouter } from './routes/faq.routes.js';
import { wishlistRouter } from './routes/wishlist.routes.js';
import { adminContentPageRouter, contentPageRouter } from './routes/contentPage.routes.js';
import { adminBannerRouter, bannerRouter } from './routes/banner.routes.js';
import { adminCategoryRouter, publicCategoryRouter } from './routes/category.routes.js';
import { adminProductRouter, publicProductRouter } from './routes/product.routes.js';

export const app = express();

app.set('trust proxy', settings.trustProxy);
app.use(helmet());
app.use(cors({ origin: settings.corsOrigin, credentials: true }));
app.use('/api/webhooks', webhookRouter);
if (settings.globalRateLimitPerMinute > 0) {
  app.use('/api', createGlobalRateLimit(settings.globalRateLimitPerMinute));
}
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api', createApiLimiter());
app.use('/api', maintenanceGuard);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: settings.appName,
    environment: settings.nodeEnv,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/public', publicRouter);
app.use('/api/admin/settings', adminSettingsRouter);
app.use('/api/categories', publicCategoryRouter);
app.use('/api/admin/categories', adminCategoryRouter);
app.use('/api/products', publicProductRouter);
app.use('/api/admin/products', adminProductRouter);
app.use('/api/orders', orderRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/vouchers', voucherRouter);
app.use('/api/reviews', reviewRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/admin/reviews', adminReviewRouter);
app.use('/api/admin/reports', reportRouter);
app.use('/api/admin/vouchers', adminVoucherRouter);
app.use('/api/admin/orders', adminOrderRouter);
app.use('/api/admin/provider', providerRouter);
app.use('/api/support', supportRouter);
app.use('/api/admin/support', adminSupportRouter);
app.use('/api/faqs', faqRouter);
app.use('/api/wishlist', wishlistRouter);
app.use('/api/pages', contentPageRouter);
app.use('/api/admin/pages', adminContentPageRouter);
app.use('/api/banners', bannerRouter);
app.use('/api/admin/banners', adminBannerRouter);
app.use('/api/admin/faqs', adminFaqRouter);
app.use('/api/admin/payments', adminPaymentRouter);
app.use('/api/admin/refunds', adminRefundRouter);
app.use('/api/admin', adminRouter);

if (!settings.isProduction) {
  app.get('/api/openapi.json', (req, res) => res.json(openapi));
}

app.use(notFoundHandler);
app.use(errorHandler);













