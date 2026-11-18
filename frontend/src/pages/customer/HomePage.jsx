import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkle, WaveBackdrop } from '../../components/Decor.jsx';
import { ProductCard } from '../../components/ProductCard.jsx';
import { api } from '../../services/api.js';
import { iconFor } from '../../utils/gameIcons.js';

const highlights = [
  { title: 'Proses', text: 'Instan', icon: 'M13 2 4 14h6l-1 8 9-12h-6Z' },
  { title: 'Aman &', text: 'Terpercaya', icon: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5Zm-1.2 13-3-3 1.4-1.4 1.6 1.6 4-4L16 9.6Z' },
  { title: 'Harga', text: 'Bersahabat', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM8.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm7 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM8 17l8-10 1.2 1L9.2 18Z' },
  { title: 'Ada yang', text: 'Membantu', icon: 'M12 3a8 8 0 0 0-8 8v4a3 3 0 0 0 3 3h1v-7H6v-1a6 6 0 0 1 12 0v1h-2v7h2a2 2 0 0 1-2 2h-3v2h3a4 4 0 0 0 4-4v-3a3 3 0 0 0 0-1v-4a8 8 0 0 0-8-8Z' },
];

const steps = [
  { title: 'Pilih produk', text: 'Cari game atau pulsa, lalu pilih nominalnya.' },
  { title: 'Isi data tujuan', text: 'Masukkan ID game atau nomor HP dengan teliti.' },
  { title: 'Bayar dengan QRIS', text: 'Scan kode QRIS dari aplikasi bank atau dompet digital.' },
  { title: 'Pantau pesananmu', text: 'Lihat statusnya di halaman pesanan atau Cek transaksi.' },
];

function SectionHeading({ title, to, linkText }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-5">
      <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
      {to && (
        <Link to={to} className="text-sm text-accent underline">
          {linkText}
        </Link>
      )}
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ status: 'loading', categories: [], products: [] });

  useEffect(() => {
    Promise.all([api.get('/categories'), api.get('/products', { params: { limit: 8 } })])
      .then(([categories, products]) => {
        setData({
          status: 'ready',
          categories: categories.data.categories,
          products: products.data.products,
        });
      })
      .catch(() => setData({ status: 'error', categories: [], products: [] }));
  }, []);

  function handleSearch(event) {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/produk?q=${encodeURIComponent(q)}` : '/produk');
  }

  return (
    <>
      <section className="relative isolate overflow-hidden">
        <WaveBackdrop />
        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-28 pt-10 sm:pt-14 md:pb-48 md:pt-16 lg:pb-52">
          <p className="fade-up inline-flex items-center gap-2 rounded-full bg-white/70 px-4 py-1.5 text-sm font-bold text-accent shadow-sm">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6Z" /></svg>
            Top Up Game &amp; Digital Product
          </p>
          <h1 style={{ animationDelay: '80ms' }} className="fade-up mt-5 max-w-2xl font-display text-4xl font-extrabold leading-[1.08] sm:text-5xl lg:text-6xl">
            Top Up Lebih Mudah, Lebih Hemat di <span className="italic text-accent">Syncora!</span>
          </h1>
          <svg aria-hidden="true" viewBox="0 0 240 14" className="mt-1 hidden h-3.5 w-60 text-accent-strong sm:block"><path d="M2 10C60 2 150 2 238 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
          <p style={{ animationDelay: '160ms' }} className="fade-up mt-4 max-w-md text-lg font-medium text-muted sm:text-xl">
            Proses cepat, harga terbaik, dan transaksi aman.
          </p>
          <div style={{ animationDelay: '240ms' }} className="fade-up mt-7 flex flex-wrap gap-3">
            <Link to="/produk" className="rounded-2xl bg-gradient-to-r from-accent-strong to-accent px-7 py-3.5 font-bold text-on-accent shadow-lg shadow-accent/30 hover:brightness-110">
              Mulai Top Up →
            </Link>
            <Link to="/cek-transaksi" className="rounded-2xl border border-line bg-surface/80 px-7 py-3.5 font-semibold hover:border-accent">
              Cek Transaksi
            </Link>
          </div>
        </div>
        <Sparkle className="absolute left-6 top-1/2 hidden h-6 w-6 text-accent lg:block" />
        <Sparkle className="absolute right-10 top-24 hidden h-9 w-9 text-accent lg:block" />
        <Sparkle className="absolute bottom-40 left-[44%] hidden h-5 w-5 text-accent/70 lg:block" />
        {/* Maskot Sora: frontend/public/maskot.png. Kalau tidak ada, gambar disembunyikan. */}
        <img
          src="/maskot.png"
          alt=""
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          className="float-slow pointer-events-none absolute -bottom-2 right-0 z-10 hidden h-[430px] w-auto lg:block xl:right-10 xl:h-[560px]"
        />
      </section>

      <section aria-label="Keunggulan" className="relative z-20 mx-auto -mt-16 max-w-6xl px-4 md:-mt-20">
        <ul className="card-cut grid grid-cols-2 gap-y-5 bg-surface p-5 md:grid-cols-4 md:p-6" style={{ boxShadow: '0 12px 32px -16px rgba(29, 78, 216, 0.3)' }}>
          {highlights.map((item) => (
            <li key={item.title} className="flex items-center justify-center gap-3 md:border-r md:border-line md:last:border-r-0">
              <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d={item.icon} /></svg>
              </span>
              <span className="text-sm font-bold leading-tight">{item.title}<br />{item.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-12">
        {data.status === 'loading' && <p className="text-muted">Memuat produk...</p>}
        {data.status === 'error' && (
          <p role="alert">Produk belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.</p>
        )}
        {data.status === 'ready' && (
          <>
            {data.categories.length > 0 && (
              <div className="mb-10 sm:mb-12">
                <div className="mb-6 text-center">
                  <h2 className="flex items-center justify-center gap-3 font-display text-2xl font-extrabold sm:text-3xl">
                    <Sparkle className="h-4 w-4 text-accent" />
                    Game Populer
                    <Sparkle className="h-4 w-4 text-accent" />
                  </h2>
                  <p className="mt-1 text-muted">Top up game favoritmu di Syncora sekarang juga!</p>
                  <form onSubmit={handleSearch} role="search" className="mx-auto mt-5 flex max-w-md gap-2">
                    <label htmlFor="home-search" className="sr-only">Cari produk</label>
                    <input
                      id="home-search"
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Cari game atau pulsa"
                      className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 py-2.5 text-text placeholder:text-muted"
                    />
                    <button type="submit" className="shrink-0 rounded-2xl bg-accent px-5 py-2.5 font-bold text-on-accent">Cari</button>
                  </form>
                </div>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {data.categories.map((category) => {
                    const icon = iconFor(category.name);
                    return (
                      <li key={category.id}>
                        <Link to={`/produk?kategori=${category.slug}`} className="card-glow block">
                          <span className="card-cut flex items-center gap-3 bg-surface p-4">
                            <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-surface-2 font-display text-xl font-bold text-accent">
                              {icon ? <img src={icon} alt="" className="h-full w-full object-cover" /> : category.name.charAt(0)}
                            </span>
                            <span className="min-w-0 break-words font-semibold">{category.name}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <SectionHeading title="Produk" to="/produk" linkText="Lihat semua produk" />
            {data.products.length === 0 ? (
              <p className="text-muted">Belum ada produk yang dijual.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
                {data.products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="cara-beli" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-12">
          <h2 id="cara-beli" className="font-display text-2xl font-bold sm:text-3xl">
            Cara beli
          </h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded border border-line bg-bg p-5">
                <span className="font-display text-3xl font-bold text-accent">{index + 1}</span>
                <p className="mt-2 font-bold">{step.title}</p>
                <p className="mt-1 text-sm text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-12">
        <div className="card-cut flex flex-col gap-4 bg-surface-2 p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold sm:text-2xl">Ada pertanyaan atau kendala?</h2>
            <p className="mt-1 text-muted">Cari jawabannya di pusat bantuan, atau chat langsung dengan admin.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link to="/bantuan" className="rounded bg-accent px-5 py-3 text-center font-bold text-on-accent">
              Pusat bantuan
            </Link>
            <Link to="/cek-transaksi" className="rounded border border-line px-5 py-3 text-center font-medium hover:border-accent">
              Cek transaksi
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
