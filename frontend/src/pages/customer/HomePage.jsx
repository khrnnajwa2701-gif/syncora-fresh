import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ContourBackground } from '../../components/ContourBackground.jsx';
import { ProductCard } from '../../components/ProductCard.jsx';
import { api } from '../../services/api.js';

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
      <section className="relative overflow-hidden">
        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-56 pt-14 md:pb-72 md:pt-20">
          <h1 className="max-w-3xl font-display text-5xl font-bold leading-[1.05] md:text-7xl">
            Isi game dan pulsa tanpa ribet
          </h1>
          <form onSubmit={handleSearch} role="search" className="mt-8 flex max-w-xl gap-2">
            <label htmlFor="home-search" className="sr-only">
              Cari produk
            </label>
            <input
              id="home-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari game atau pulsa"
              className="min-w-0 flex-1 rounded border border-line bg-surface px-4 py-3 text-text placeholder:text-muted"
            />
            <button type="submit" className="rounded bg-accent px-5 py-3 font-bold text-on-accent">
              Cari
            </button>
          </form>
        </div>
        <ContourBackground />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10">
        {data.status === 'loading' && <p className="text-muted">Memuat produk...</p>}
        {data.status === 'error' && (
          <p role="alert">Produk belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.</p>
        )}
        {data.status === 'ready' && (
          <>
            {data.categories.length > 0 && (
              <nav aria-label="Kategori" className="mb-8 flex flex-wrap gap-2">
                {data.categories.map((category) => (
                  <Link
                    key={category.id}
                    to={`/produk?kategori=${category.slug}`}
                    className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent hover:text-accent"
                  >
                    {category.name}
                  </Link>
                ))}
              </nav>
            )}
            <h2 className="mb-5 font-display text-3xl font-bold">Produk</h2>
            {data.products.length === 0 ? (
              <p className="text-muted">Belum ada produk yang dijual.</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {data.products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
}
