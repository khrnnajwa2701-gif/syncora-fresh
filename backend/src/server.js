import { app } from './app.js';
import { settings } from './config/settings.js';
import { prisma } from './config/database.js';
import { processFulfillmentQueue } from './services/fulfillment.service.js';
import { expireStaleOrders } from './services/order.service.js';
import { reconcilePendingPayments } from './services/payment.service.js';

const server = app.listen(settings.port, settings.host, (error) => {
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

setInterval(() => {
  expireStaleOrders().catch((error) => console.error('Pembersihan pesanan gagal:', error.message));
}, 10 * 60 * 1000).unref();

let shuttingDown = false;

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} diterima, server dimatikan dengan rapi`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 15 * 1000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
