import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime, fulfillmentLabels, orderStatusLabels, paymentMethodLabels, paymentStatusLabels } from '../../utils/orderLabels.js';

const LIMIT = 20;

export function AdminOrdersPage() {
  const [page, setPage] = useState(1);
  const [orderStatus, setOrderStatus] = useState('');
  const [q, setQ] = useState('');
  const { user } = useAuth();
  const [actionError, setActionError] = useState('');
  const { loading, data, error, reload } = useApiData('/admin/orders', {
    page,
    limit: LIMIT,
    orderStatus: orderStatus || undefined,
    q: q || undefined,
  });
  const totalPages = data ? Math.max(1, Math.ceil(data.pagination.total / LIMIT)) : 1;

  async function handleRefund(order) {
    const reason = window.prompt(`Alasan refund ke saldo pembeli untuk ${order.orderNumber}`);
    if (!reason) return;
    setActionError('');
    try {
      await api.post(`/admin/orders/${order.id}/refund`, { reason });
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    }
  }

  async function resolveItem(order, item, status) {
    const label = status === 'SUCCESS' ? 'terkirim' : 'gagal dan refund ke saldo';
    if (!window.confirm(`Tandai barang ini ${label}?`)) return;
    let serialNumber;
    if (status === 'SUCCESS') {
      serialNumber = window.prompt('Kode atau SN untuk pembeli (boleh kosong)') || undefined;
    }
    setActionError('');
    try {
      await api.post(`/admin/orders/${order.id}/items/${item.id}/resolve`, { status, serialNumber });
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    }
  }

  function handleSearch(event) {
    event.preventDefault();
    setPage(1);
    setQ(new FormData(event.currentTarget).get('q').trim());
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Pesanan</h1>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <form onSubmit={handleSearch} role="search" className="flex min-w-64 flex-1 gap-2">
          <label htmlFor="order-search" className="sr-only">Cari nomor pesanan</label>
          <input id="order-search" name="q" type="search" placeholder="Cari nomor pesanan" className="min-w-0 flex-1 rounded border border-line bg-surface px-3 py-2 text-text placeholder:text-muted" />
          <button type="submit" className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent">Cari</button>
        </form>
        <label className="text-sm font-medium">
          Status
          <select
            value={orderStatus}
            onChange={(event) => {
              setPage(1);
              setOrderStatus(event.target.value);
            }}
            className="ml-2 rounded border border-line bg-surface px-3 py-2 text-text"
          >
            <option value="">Semua</option>
            {Object.entries(orderStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      {actionError && <p role="alert" className="mt-4 text-sm font-medium">{actionError}</p>}
      {loading && <p className="mt-6 text-muted">Memuat pesanan...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.orders.length === 0 && <p className="mt-6 text-muted">Pesanan tidak ditemukan.</p>}

      {data && data.orders.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.orders.map((order) => (
            <li key={order.id} className="flex flex-wrap justify-between gap-x-6 gap-y-2 py-4">
              <div className="min-w-0">
                <p className="break-all font-medium">{order.orderNumber}</p>
                <p className="text-sm text-muted">{order.user.username}, {formatDateTime(order.createdAt)}</p>
                <ul className="mt-1 text-sm">
                  {order.items.map((item) => (
                    <li key={item.id} className="mt-1 break-all">
                      {item.productSnapshot.productName}, {item.productSnapshot.variantName}
                      {Object.values(item.destination).length > 0 && ` (tujuan: ${Object.values(item.destination).join(' / ')})`}
                      <span className="block text-muted">
                        {fulfillmentLabels[item.fulfillmentStatus]}
                        {item.providerMessage ? `: ${item.providerMessage}` : ''}
                        {item.serialNumber ? `, SN ${item.serialNumber}` : ''}
                      </span>
                      {item.fulfillmentStatus === 'MANUAL_REQUIRED' && user.permissions.includes('order.update') && (
                        <span className="mt-1 flex flex-wrap gap-2">
                          <button type="button" onClick={() => resolveItem(order, item, 'SUCCESS')} className="rounded border border-line px-3 py-1 hover:border-accent">Tandai terkirim</button>
                          <button type="button" onClick={() => resolveItem(order, item, 'FAILED')} className="rounded border border-line px-3 py-1 hover:border-accent">Tandai gagal</button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="sm:text-right">
                <p className="font-bold text-accent">{formatRupiah(order.totalAmount)}</p>
                {user.permissions.includes('refund.process') && order.paymentStatus === 'PAID' && ['PAID', 'FAILED', 'CANCELLED'].includes(order.orderStatus) && (
                  <button type="button" onClick={() => handleRefund(order)} className="my-1 rounded border border-line px-3 py-1.5 text-sm hover:border-accent">
                    Refund ke saldo
                  </button>
                )}
                <p className="text-sm">{orderStatusLabels[order.orderStatus]}</p>
                <p className="text-sm text-muted">
                  {paymentMethodLabels[order.paymentMethod]}, {paymentStatusLabels[order.paymentStatus].toLowerCase()}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav aria-label="Halaman" className="mt-5 flex items-center gap-4 text-sm">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="text-accent underline disabled:opacity-50">Sebelumnya</button>
          <span className="text-muted">Halaman {page} dari {totalPages}</span>
          <button type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="text-accent underline disabled:opacity-50">Berikutnya</button>
        </nav>
      )}
    </section>
  );
}


