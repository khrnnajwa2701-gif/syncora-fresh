import { app } from './app.js';
import { settings } from './config/settings.js';
import { processFulfillmentQueue } from './services/fulfillment.service.js';
import { reconcilePendingPayments } from './services/payment.service.js';

app.listen(settings.port, (error) => {
  if (error) {
    console.error('Server gagal menyala:', error.message);
    process.exit(1);
  }

  console.log(`${settings.appName} backend berjalan di http://localhost:${settings.port}`);
});

setInterval(() => {
  reconcilePendingPayments().catch((error) => console.error('Rekonsiliasi pembayaran gagal:', error.message));
}, 60 * 1000).unref();

setInterval(() => {
  processFulfillmentQueue().catch((error) => console.error('Antrean pengiriman gagal:', error.message));
}, 60 * 1000).unref();
