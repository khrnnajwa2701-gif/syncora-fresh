import { useEffect, useRef, useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const sourceLabels = {
  DEPOSIT: 'Deposit',
  ORDER_PAYMENT: 'Pembayaran pesanan',
  REFUND: 'Refund',
  ADJUSTMENT: 'Penyesuaian',
};

function ActiveDeposit({ deposit, onFinished }) {
  useEffect(() => {
    let active = true;
    const timer = setInterval(async () => {
      try {
        const { data } = await api.get(`/wallet/deposits/${deposit.id}`);
        if (active && data.deposit.status !== 'PENDING') onFinished();
      } catch {
        // Pengecekan berikutnya akan mencoba lagi.
      }
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [deposit.id, onFinished]);

  return (
    <div className="mt-4 rounded border border-line p-4">
      <p className="break-all text-sm text-muted">{deposit.depositNumber}</p>
      <img src={deposit.payment.qrImage} alt="Kode QRIS untuk deposit" className="mt-2 h-64 w-64 max-w-full rounded bg-white p-2" />
      <p className="mt-3 text-lg font-bold">Bayar {formatRupiah(deposit.payment.chargedAmount)}</p>
      {Number(deposit.payment.feeAmount) > 0 && (
        <p className="text-sm text-muted">Sudah termasuk biaya layanan {formatRupiah(deposit.payment.feeAmount)}.</p>
      )}
      <p className="text-sm text-muted">Berlaku sampai {formatDateTime(deposit.payment.expiresAt)}.</p>
      <p className="mt-2 text-sm" aria-live="polite">Saldo bertambah otomatis setelah pembayaran diterima.</p>
    </div>
  );
}

export function WalletPage() {
  const { loading, data, error, reload } = useApiData('/wallet', { limit: 20 });
  const key = useRef(null);
  const [deposit, setDeposit] = useState(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleDeposit(event) {
    event.preventDefault();
    const amount = Number(new FormData(event.currentTarget).get('amount'));
    key.current ??= crypto.randomUUID();
    setFormError('');
    setSubmitting(true);
    try {
      const response = await api.post('/wallet/deposits', { amount }, { headers: { 'Idempotency-Key': key.current } });
      key.current = null;
      setDeposit(response.data.deposit);
    } catch (requestError) {
      setFormError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  function handleFinished() {
    setDeposit(null);
    reload();
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Saldo</h1>
      {loading && <p className="mt-4 text-muted">Memuat saldo...</p>}
      {error && <p role="alert" className="mt-4">{error}</p>}
      {data && <p className="mt-3 font-display text-5xl font-bold text-accent">{formatRupiah(data.balance)}</p>}

      <div className="mt-8">
        <h2 className="font-display text-2xl font-bold">Isi saldo</h2>
        {deposit ? (
          <ActiveDeposit deposit={deposit} onFinished={handleFinished} />
        ) : (
          <form
            onSubmit={handleDeposit}
            onChange={() => {
              key.current = null;
            }}
            className="mt-3 flex flex-wrap items-end gap-3"
          >
            <label className="min-w-48 flex-1 text-sm font-medium">
              Nominal, Rp 10.000 sampai Rp 5.000.000
              <input name="amount" type="number" min="10000" max="5000000" step="1" required className="mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text" />
            </label>
            <button type="submit" disabled={submitting} className="rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
              {submitting ? 'Membuat QRIS...' : 'Isi saldo dengan QRIS'}
            </button>
          </form>
        )}
        {formError && <p role="alert" className="mt-3 text-sm font-medium">{formError}</p>}
      </div>

      <div className="mt-10">
        <h2 className="font-display text-2xl font-bold">Riwayat saldo</h2>
        {data && data.transactions.length === 0 && <p className="mt-3 text-muted">Belum ada perubahan saldo.</p>}
        {data && data.transactions.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {data.transactions.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3">
                <span>
                  <span className="block font-medium">{sourceLabels[item.source]}</span>
                  <span className="block text-sm text-muted">{formatDateTime(item.createdAt)}</span>
                </span>
                <span className="text-right">
                  <span className={`block font-bold ${item.type === 'CREDIT' ? 'text-accent' : ''}`}>
                    {item.type === 'CREDIT' ? '+' : '-'}{formatRupiah(item.amount)}
                  </span>
                  <span className="block text-sm text-muted">Saldo akhir {formatRupiah(item.balanceAfter)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
