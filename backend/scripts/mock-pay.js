import { createHmac } from 'node:crypto';
import { prisma } from '../src/config/database.js';
import { settings } from '../src/config/settings.js';

try {
  if (settings.npay.mode !== 'mock' || settings.isProduction) {
    throw new Error('Skrip ini hanya untuk mode mock.');
  }
  const orderNumber = process.argv[2];
  if (!orderNumber) throw new Error('Gunakan: node --env-file=.env scripts/mock-pay.js NOMOR_PESANAN');

  const payment = await prisma.payment.findFirst({
    where: { status: 'UNPAID', gatewayReference: { startsWith: 'mock-' }, OR: [{ order: { orderNumber } }, { deposit: { depositNumber: orderNumber } }] },
  });
  if (!payment) throw new Error('Tidak ada QR mock yang aktif untuk pesanan ini.');

  const body = JSON.stringify({
    event: 'transaction.paid',
    id: payment.gatewayReference,
    amount: payment.chargedAmount.toNumber(),
    status: 'paid',
    paid_at: new Date().toISOString(),
  });
  const signature = createHmac('sha256', settings.npay.webhookSecret).update(body).digest('hex');
  const response = await fetch(`http://localhost:${settings.port}/api/webhooks/npay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-NPay-Signature': signature },
    body,
  });
  console.log(`Simulasi webhook dikirim, jawaban server: ${response.status}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

