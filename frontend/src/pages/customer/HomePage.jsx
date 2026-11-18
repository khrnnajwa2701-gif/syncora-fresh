import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BottomWave, FloatingIcons, WaveBackdrop, fadeBottom } from '../../components/Decor.jsx';
import { ProductCard } from '../../components/ProductCard.jsx';
import { api } from '../../services/api.js';

const highlights = [
  { title: 'Bayar pakai QRIS', text: 'Satu kode untuk semua bank dan dompet digital.' },
  { title: 'Cek tanpa login', text: 'Lacak pesanan dengan nomor pesanan di halaman Cek transaksi.' },
  { title: 'Ada yang membantu', text: 'Chat dengan admin lewat tombol di pojok layar.' },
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
        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-48 pt-10 sm:pt-14 md:pb-72 md:pt-20">
          <p className="fade-up font-display text-sm font-bold uppercase tracking-widest text-accent">Many paths, one connection</p>
          <h1 style={{ animationDelay: '80ms' }} className="fade-up mt-3 max-w-3xl font-display text-4xl font-bold leading-[1.08] sm:text-5xl md:text-6xl lg:text-7xl">
            Isi game dan pulsa tanpa ribet
          </h1>
          <p style={{ animationDelay: '160ms' }} className="fade-up mt-4 max-w-xl text-base text-muted sm:text-lg">
            Top up game, pulsa, dan saldo dompet digital di satu tempat. Bayar dengan QRIS.
          </p>
          <form onSubmit={handleSearch} role="search" style={{ animationDelay: '240ms' }} className="fade-up mt-8 flex max-w-xl gap-2">
            <label htmlFor="home-search" className="sr-only">
              Cari produk
            </label>
            <input
              id="home-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari game atau pulsa"
              className="min-w-0 flex-1 rounded border border-line bg-surface px-4 py-3 text-base text-text placeholder:text-muted"
            />
            <button type="submit" className="shrink-0 rounded bg-accent px-5 py-3 font-bold text-on-accent">
              Cari
            </button>
          </form>
          {data.categories.length > 0 && (
            <nav aria-label="Pintasan kategori" className="mt-5 flex max-w-2xl gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
              {data.categories.slice(0, 6).map((category) => (
                <Link
                  key={category.id}
                  to={`/produk?kategori=${category.slug}`}
                  className="shrink-0 rounded border border-line bg-surface px-3 py-2 text-sm hover:border-accent hover:text-accent"
                >
                  {category.name}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {/* Maskot Sora. Filenya ada di frontend/public/maskot.png. Kalau tidak ada, gambar disembunyikan. */}
        <FloatingIcons className="bottom-[5%] right-[37%] hidden h-[280px] w-[300px] xl:block" />
        <img
          src="/maskot.png"
          alt=""
          style={fadeBottom}
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          className="float-slow pointer-events-none absolute -bottom-6 right-4 z-10 hidden h-[440px] w-auto lg:block xl:right-16 xl:h-[500px]"
        />
        <BottomWave />
      </section>

      <section aria-label="Keunggulan" className="relative z-10 mx-auto -mt-6 max-w-6xl px-4 md:-mt-10">
        <ul className="grid gap-3 md:grid-cols-3">
          {highlights.map((item) => (
            <li key={item.title} className="card-cut bg-surface p-5">
              <p className="font-display text-lg font-bold text-accent">{item.title}</p>
              <p className="mt-1 text-sm text-muted">{item.text}</p>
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
                <SectionHeading title="Pilih game dan layanan" />
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {data.categories.map((category) => (
                    <li key={category.id}>
                      <Link to={`/produk?kategori=${category.slug}`} className="card-glow block">
                        <span className="card-cut flex items-center gap-3 bg-surface p-4">
                          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-surface-2 font-display text-xl font-bold text-accent">
                            {category.name.charAt(0)}
                          </span>
                          <span className="min-w-0 break-words font-medium">{category.name}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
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
