import { Link } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime, orderStatusLabels } from '../../utils/orderLabels.js';

export function BuyerDashboardPage() {
  const { user } = useAuth();
  const wallet = useApiData('/wallet', { limit: 1 });
  const orders = useApiData('/orders', { limit: 5 });

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Halo, {user.username}</h1>

      <div className="card-cut mt-6 flex flex-wrap items-center justify-between gap-4 bg-surface p-6">
        <div>
          <p className="text-sm text-muted">Saldo SYNCORA</p>
          <p className="font-display text-4xl font-bold text-accent">{wallet.data ? formatRupiah(wallet.data.balance) : '...'}</p>
        </div>
        <Link to="/saldo" className="rounded bg-accent px-5 py-3 font-bold text-on-accent">Isi saldo</Link>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold">Pesanan terakhir</h2>
        <Link to="/pesanan" className="text-sm text-accent underline">Lihat semua</Link>
      </div>
      {orders.error && <p role="alert" className="mt-3">{orders.error}</p>}
      {orders.data?.orders.length === 0 && (
        <p className="mt-3 text-muted">Belum ada pesanan. <Link to="/produk" className="text-accent underline">Lihat produk</Link></p>
      )}
      {orders.data?.orders.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {orders.data.orders.map((order) => (
            <li key={order.id}>
              <Link to={`/pesanan/${order.id}`} className="flex flex-wrap justify-between gap-3 py-3 hover:text-accent">
                <span className="min-w-0">
                  <span className="block font-medium">{order.items[0]?.productSnapshot.productName}</span>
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
      <Link to="/profil" className="mt-8 inline-block text-accent underline">Kelola profil</Link>
    </section>
  );
}
