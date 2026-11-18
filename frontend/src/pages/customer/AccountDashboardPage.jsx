import { Link } from 'react-router-dom';
import { Sparkle } from '../../components/Decor.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime, orderStatusLabels } from '../../utils/orderLabels.js';

// Gambar ikon game ada di frontend/public/ikon. Kategori tanpa gambar memakai huruf pertama.
const gameIcons = [
  { match: 'mobile legends', src: '/ikon/game-1.png' },
  { match: 'genshin', src: '/ikon/game-2.png' },
  { match: 'free fire', src: '/ikon/game-3.png' },
  { match: 'pubg', src: '/ikon/game-4.png' },
  { match: 'call of duty', src: '/ikon/game-5.png' },
];
const iconFor = (name) => gameIcons.find((item) => name.toLowerCase().includes(item.match))?.src;

// Bayangan biru lembut. Dipasang lewat style karena kelas card-cut sudah punya box-shadow sendiri.
const softShadow = { boxShadow: '0 22px 44px -22px rgba(29, 78, 216, 0.55), 0 4px 12px -4px rgba(29, 78, 216, 0.18)' };
const liftClass = 'transition duration-200 hover:-translate-y-1';

const statusTone = (status) => {
  if (status === 'SUCCESS') return 'bg-emerald-500/20 text-emerald-600';
  if (status === 'FAILED' || status === 'CANCELLED') return 'bg-red-500/20 text-red-500';
  return 'bg-amber-500/20 text-amber-600';
};

function Panel({ title, to, linkText, children, className = '' }) {
  return (
    <section style={softShadow} className={`card-cut ${liftClass} bg-gradient-to-br from-surface via-surface to-surface-2/70 p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {to && <Link to={to} className="text-sm font-semibold text-accent">{linkText} →</Link>}
      </div>
      {children}
    </section>
  );
}

export function AccountDashboardPage() {
  const wallet = useApiData('/wallet', { limit: 1 });
  const orders = useApiData('/orders', { limit: 4 });
  const categories = useApiData('/categories');
  const topCategories = (categories.data?.categories ?? []).slice(0, 5);

  return (
    <div className="mx-auto grid max-w-6xl gap-5 px-3 pt-6 sm:px-5 lg:grid-cols-3">
      <section style={softShadow} className="card-cut relative isolate flex min-h-[230px] items-center overflow-hidden bg-gradient-to-br from-surface-2 via-accent/20 to-accent/50 p-6 lg:col-span-2">
        <Sparkle className="absolute right-6 top-5 h-6 w-6 text-accent" />
        <Sparkle className="absolute bottom-6 left-[42%] hidden h-4 w-4 text-accent/70 sm:block" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-3 left-6 top-3 hidden w-[36%] items-end justify-center sm:flex">
          <div className="absolute inset-x-2 bottom-0 top-6 rounded-full bg-white/40 blur-2xl" />
          <img
            src="/maskot.png"
            alt=""
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
            className="relative h-full max-h-[215px] w-auto drop-shadow-[0_12px_18px_rgba(29,78,216,0.35)]"
          />
        </div>
        <div className="relative ml-auto w-full max-w-sm sm:w-[58%]">
          <h1 className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            Top Up Game Lebih Mudah di <span className="italic text-accent">Syncora!</span>
          </h1>
          <p className="mt-3 inline-block rounded-full bg-accent px-4 py-1.5 text-sm font-bold text-on-accent">Cepat · Aman · Terpercaya</p>
          <div>
            <Link to="/produk" className="mt-4 inline-block text-sm font-bold text-accent underline">Lihat semua produk</Link>
          </div>
        </div>
      </section>

      <section style={softShadow} className={`card-cut ${liftClass} relative isolate flex flex-col justify-between gap-4 overflow-hidden bg-gradient-to-br from-surface via-surface to-accent/25 p-5`}>
        <div aria-hidden="true" className="absolute -bottom-10 -right-10 -z-10 h-40 w-40 rounded-full bg-accent/25 blur-2xl" />
        <Sparkle className="absolute right-5 top-4 h-5 w-5 text-accent/80" />
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-muted">
            <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 7l12-3v3M16 14h2" /></svg>
            </span>
            Saldo Akun
          </p>
          <p className="mt-3 font-display text-4xl font-extrabold text-accent">{wallet.data ? formatRupiah(wallet.data.balance) : '...'}</p>
          {wallet.error && <p role="alert" className="mt-1 text-sm">Saldo belum bisa dimuat.</p>}
        </div>
        <Link to="/saldo" className="rounded-2xl bg-gradient-to-r from-accent-strong to-accent px-5 py-3 text-center font-bold text-on-accent shadow-md shadow-accent/30 hover:brightness-110">
          Top Up Sekarang →
        </Link>
      </section>

      <Panel title="Menu Top Up" to="/produk" linkText="Lihat Semua" className="lg:col-span-1">
        {categories.error && <p role="alert" className="text-sm">Menu belum bisa dimuat.</p>}
        <ul className="grid grid-cols-3 gap-3">
          {topCategories.map((category) => {
            const src = iconFor(category.name);
            return (
              <li key={category.id}>
                <Link to={`/produk?kategori=${category.slug}`} className="card-glow flex flex-col items-center gap-2 text-center">
                  <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-surface-2 font-display text-xl font-bold text-accent shadow-sm">
                    {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : category.name.charAt(0)}
                  </span>
                  <span className="text-xs font-semibold leading-tight">{category.name}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <Link to="/produk" className="card-glow flex flex-col items-center gap-2 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-strong to-accent text-on-accent">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d="M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z" /></svg>
              </span>
              <span className="text-xs font-semibold leading-tight">& Lainnya</span>
            </Link>
          </li>
        </ul>
      </Panel>

      <Panel title="Transaksi Terbaru" to="/pesanan" linkText="Lihat Semua" className="lg:col-span-1">
        {orders.error && <p role="alert" className="text-sm">{orders.error}</p>}
        {orders.data?.orders.length === 0 && (
          <p className="text-sm text-muted">Belum ada pesanan. <Link to="/produk" className="font-semibold text-accent underline">Lihat produk</Link></p>
        )}
        {orders.data?.orders.length > 0 && (
          <ul className="divide-y divide-line">
            {orders.data.orders.map((order) => (
              <li key={order.id}>
                <Link to={`/pesanan/${order.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-accent">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{order.items[0]?.productSnapshot.productName}</span>
                    <span className="block text-xs text-muted">{formatDateTime(order.createdAt)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-bold">{formatRupiah(order.totalAmount)}</span>
                    <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${statusTone(order.orderStatus)}`}>
                      {orderStatusLabels[order.orderStatus]}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Butuh bantuan?" className="lg:col-span-1">
        <p className="text-sm text-muted">Ada kendala dengan pesanan? Cari jawabannya di pusat bantuan, atau cek status dengan nomor pesanan.</p>
        <div className="mt-4 flex flex-col gap-2">
          <Link to="/bantuan" className="rounded-2xl bg-accent px-4 py-2.5 text-center text-sm font-bold text-on-accent hover:bg-accent-strong">Pusat bantuan</Link>
          <Link to="/cek-transaksi" className="rounded-2xl border border-line px-4 py-2.5 text-center text-sm font-semibold hover:border-accent">Cek transaksi</Link>
        </div>
      </Panel>
    </div>
  );
}
