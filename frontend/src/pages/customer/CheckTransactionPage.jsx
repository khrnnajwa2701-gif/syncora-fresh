import { useState } from 'react';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatDateTime, fulfillmentLabels, orderStatusLabels, paymentStatusLabels } from '../../utils/orderLabels.js';

export function CheckTransactionPage() {
  const [transaction, setTransaction] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const orderNumber = new FormData(event.currentTarget).get('orderNumber').trim();
    setError('');
    setTransaction(null);
    setLoading(true);
    try {
      const { data } = await api.get(`/public/transactions/${encodeURIComponent(orderNumber)}`);
      setTransaction(data.transaction);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Cek transaksi</h1>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-wrap gap-2">
        <label className="min-w-56 flex-1 text-sm font-medium">
          <span className="sr-only">Nomor pesanan</span>
          <input name="orderNumber" required placeholder="SYN-..." autoComplete="off" className="w-full rounded border border-line bg-surface px-3 py-2.5 text-text placeholder:text-muted" />
        </label>
        <button type="submit" disabled={loading} className="rounded bg-accent px-5 py-2.5 font-bold text-on-accent disabled:opacity-60">
          {loading ? 'Mencari...' : 'Cek'}
        </button>
      </form>
      {error && <p role="alert" className="mt-4 font-medium">{error}</p>}
      {transaction && (
        <div className="card-cut mt-6 bg-surface p-5">
          <p className="break-all font-medium">{transaction.orderNumber}</p>
          <p className="text-sm text-muted">{formatDateTime(transaction.createdAt)}</p>
          <p className="mt-3">Pesanan: {orderStatusLabels[transaction.orderStatus]}</p>
          <p>Pembayaran: {paymentStatusLabels[transaction.paymentStatus]}</p>
          <ul className="mt-3 text-sm">
            {transaction.items.map((item) => (
              <li key={`${item.productName}-${item.variantName}`}>
                {item.productName}, {item.variantName}: {fulfillmentLabels[item.fulfillmentStatus]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
