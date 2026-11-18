import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApiData } from '../hooks/useApiData.js';

const number = (value) => new Intl.NumberFormat('id-ID').format(value);

function Stars({ value }) {
  const full = Math.round(value);
  return (
    <span aria-label={`${full} dari 5 bintang`} className="text-amber-500">
      {'★'.repeat(full)}
      <span className="text-line">{'★'.repeat(5 - full)}</span>
    </span>
  );
}

// Semua angka & ulasan di sini asli dari database (ulasan hanya yang sudah disetujui admin).
export default function HomeSocialProof() {
  const stats = useApiData('/home/stats');
  const reviews = useApiData('/home/reviews');

  useEffect(() => {
    const timer = setInterval(() => stats.reload?.(), 30000);
    return () => clearInterval(timer);
  }, [stats.reload]);

  const s = stats.data?.stats;
  const list = reviews.data?.reviews ?? [];
  const tiles = s
    ? [
        { key: 'online', label: 'Pengguna online', value: s.onlineNow, live: true },
        { key: 'users', label: 'Pengguna terdaftar', value: s.registeredUsers },
        { key: 'orders', label: 'Pesanan berhasil', value: s.successfulOrders },
      ].filter((tile) => tile.value > 0)
    : [];

  if (!s && !stats.loading && !list.length && reviews.loading !== false) return null;

  return (
    <section aria-label="Komunitas Syncora" className="mx-auto mt-10 max-w-6xl px-4 pb-4">
      {tiles.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {tiles.map((tile) => (
            <li key={tile.key} className="card-cut flex items-center gap-3 bg-surface p-4" style={{ boxShadow: '0 8px 24px -14px rgba(29,78,216,0.25)' }}>
              {tile.live ? (
                <span aria-hidden="true" className="relative flex h-3 w-3">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
                </span>
              ) : (
                <span aria-hidden="true" className="h-3 w-3 rounded-full bg-accent/60" />
              )}
              <span>
                <span className="block text-2xl font-extrabold leading-none">{number(tile.value)}</span>
                <span className="text-sm text-muted">{tile.label}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="card-cut mt-4 bg-surface p-5" style={{ boxShadow: '0 8px 24px -14px rgba(29,78,216,0.25)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Kata pembeli</h2>
          {s?.averageRating ? (
            <span className="text-sm text-muted">
              <Stars value={s.averageRating} /> <b className="text-text">{s.averageRating.toFixed(1)}</b> dari {number(s.reviewCount)} ulasan
            </span>
          ) : null}
        </div>
        {list.length > 0 ? (
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {list.map((review) => (
              <li key={review.id} className="rounded-2xl border border-line bg-surface-2 p-4">
                <Stars value={review.rating} />
                <p className="mt-2 text-sm leading-relaxed">{review.comment}</p>
                <p className="mt-3 text-xs text-muted">{review.name} · {review.productName}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Belum ada ulasan. Selesaikan pesanan pertamamu dan jadi yang pertama memberi ulasan!{' '}
            <Link to="/masuk" state={{ from: '/produk' }} className="font-semibold text-accent">Mulai Top Up →</Link>
          </p>
        )}
      </div>
    </section>
  );
}
