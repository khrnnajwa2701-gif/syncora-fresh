export const orderStatusLabels = {
  PENDING: 'Menunggu pembayaran',
  PAID: 'Sudah dibayar',
  PROCESSING: 'Sedang diproses',
  SUCCESS: 'Berhasil',
  FAILED: 'Gagal',
  REFUNDED: 'Dana dikembalikan',
  CANCELLED: 'Dibatalkan',
};

export const paymentStatusLabels = {
  UNPAID: 'Belum dibayar',
  PAID: 'Sudah dibayar',
  EXPIRED: 'Kedaluwarsa',
  FAILED: 'Gagal',
  REFUNDED: 'Dana dikembalikan',
};

export const paymentMethodLabels = {
  QRIS: 'QRIS',
  WALLET: 'Saldo SYNCORA',
};

const dateTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDateTime(value) {
  return dateTime.format(new Date(value));
}
