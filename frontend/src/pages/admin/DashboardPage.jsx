import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';

const statItems = [
  { key: 'buyers', label: 'Pembeli' },
  { key: 'activeProducts', label: 'Produk aktif' },
  { key: 'orders', label: 'Pesanan' },
  { key: 'pendingOrders', label: 'Pesanan menunggu' },
];

function Stats() {
  const { loading, data, error } = useApiData('/admin/dashboard');

  if (loading) return <p className="mt-6 text-muted">Memuat ringkasan...</p>;
  if (error) return <p role="alert" className="mt-6">{error}</p>;

  return (
    <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {statItems.map((item) => (
        <div key={item.key} className="card-cut bg-surface p-5">
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd className="mt-1 font-display text-4xl font-bold text-accent">{data.stats[item.key]}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Dashboard</h1>
      {user.permissions.includes('dashboard.read') ? (
        <Stats />
      ) : (
        <p className="mt-3 text-muted">Halo, {user.username}. Pilih menu sesuai izin kamu.</p>
      )}
    </section>
  );
}
