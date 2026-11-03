import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { getErrorMessage } from '../utils/apiError.js';
import { formatRupiah } from '../utils/format.js';
import { formatDateTime } from '../utils/orderLabels.js';

const POLL_MS = 5000;

export function PaymentPanel({ order, onPaid }) {
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (order.paymentMethod !== 'QRIS') return undefined;
    let active = true;

    async function check() {
      try {
        const { data } = await api.get(`/orders/${order.id}/payment`);
        if (!active) return;
        if (data.order.paymentStatus === 'PAID') {
          onPaid();
          return;
        }
        setPayment(data.payment?.status === 'UNPAID' ? data.payment : null);
      } catch {
        // Pengecekan berikutnya akan mencoba lagi.
      }
    }

    check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [order.id, order.paymentMethod, onPaid]);

  async function payWithWallet() {
    setError('');
    setStarting(true);
    try {
      await api.post(`/orders/${order.id}/payments/wallet`);
      onPaid();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setStarting(false);
    }
  }

  async function startPayment() {
    setError('');
    setStarting(true);
    try {
      const { data } = await api.post(`/orders/${order.id}/payments/qris`);
      setPayment(data.payment);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setStarting(false);
    }
  }

  if (order.paymentMethod !== 'QRIS') {
    return (
      <div className="mt-6 rounded border border-line p-4">
        <h2 className="font-display text-xl font-bold">Bayar dengan saldo</h2>
        {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
        <button type="button" onClick={payWithWallet} disabled={starting} className="mt-3 rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {starting ? 'Memproses...' : `Bayar ${formatRupiah(order.totalAmount)} dari saldo`}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6 rounded border border-line p-4">
      <h2 className="font-display text-xl font-bold">Pembayaran QRIS</h2>
      {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
      {!payment && (
        <button type="button" onClick={startPayment} disabled={starting} className="mt-3 rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {starting ? 'Membuat QRIS...' : 'Tampilkan QRIS'}
        </button>
      )}
      {payment && (
        <div className="mt-3">
          <img src={payment.qrImage} alt="Kode QRIS untuk pembayaran pesanan" className="h-64 w-64 max-w-full rounded bg-white p-2" />
          <p className="mt-3 text-lg font-bold">Bayar {formatRupiah(payment.chargedAmount)}</p>
          {Number(payment.feeAmount) > 0 && <p className="text-sm text-muted">Sudah termasuk biaya layanan {formatRupiah(payment.feeAmount)}.</p>}
          <p className="text-sm text-muted">Berlaku sampai {formatDateTime(payment.expiresAt)}.</p>
          <p className="mt-2 text-sm" aria-live="polite">Halaman ini akan berubah otomatis setelah pembayaran diterima.</p>
        </div>
      )}
    </div>
  );
}

