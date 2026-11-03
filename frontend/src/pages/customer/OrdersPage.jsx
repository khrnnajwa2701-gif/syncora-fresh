import { Link } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime, orderStatusLabels } from '../../utils/orderLabels.js';

export function OrdersPage() {
  const { loading, data, error } = useApiData('/orders', { limit: 50 });

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Pesanan saya</h1>
      {loading && <p className="mt-6 text-muted">Memuat pesanan...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.orders.length === 0 && (
        <p className="mt-6 text-muted">
          Belum ada pesanan. <Link to="/produk" className="text-accent underline">Lihat produk</Link>
        </p>
      )}
      {data && data.orders.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.orders.map((order) => (
            <li key={order.id}>
              <Link to={`/pesanan/${order.id}`} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-4 hover:text-accent">
                <span className="min-w-0">
                  <span className="block font-medium">{order.items[0]?.productSnapshot.productName}</span>
                  <span className="block break-all text-sm text-muted">{order.orderNumber}</span>
                  <span className="block text-sm text-muted">{formatDateTime(order.createdAt)}</span>
                </span>
                <span className="text-right">
                  <span className="block font-bold">{formatRupiah(order.totalAmount)}</span>
                  <span className="block text-sm text-muted">{orderStatusLabels[order.orderStatus]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
