import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ProductCard } from '../../components/ProductCard.jsx';
import { api } from '../../services/api.js';

const LIMIT = 12;

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const category = searchParams.get('kategori') ?? '';
  const page = Math.max(1, Number(searchParams.get('halaman')) || 1);
  const key = searchParams.toString();
  const [categories, setCategories] = useState([]);
  const [result, setResult] = useState({ key: null });

  useEffect(() => {
    let active = true;
    api.get('/categories').then((response) => {
      if (active) setCategories(response.data.categories);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api
      .get('/products', { params: { q: q || undefined, category: category || undefined, page, limit: LIMIT } })
      .then((response) => {
        if (active) setResult({ key, status: 'ready', ...response.data });
      })
      .catch(() => {
        if (active) setResult({ key, status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [key, q, category, page]);

  function linkWith(changes) {
    const next = new URLSearchParams(searchParams);
    next.delete('halaman');
    Object.entries(changes).forEach(([name, value]) => {
      if (value) next.set(name, value);
      else next.delete(name);
    });
    const text = next.toString();
    return text ? `/produk?${text}` : '/produk';
  }

  function handleSearch(event) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q').trim();
    const next = new URLSearchParams(searchParams);
    next.delete('halaman');
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next);
  }

  const loading = result.key !== key;
  const totalPages = result.pagination ? Math.max(1, Math.ceil(result.pagination.total / LIMIT)) : 1;
  const pillClass = (selected) =>
    `rounded border px-3 py-1.5 text-sm ${selected ? 'border-accent text-accent' : 'border-line hover:border-accent'}`;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Semua produk</h1>

      <form key={q} onSubmit={handleSearch} role="search" className="mt-6 flex max-w-xl gap-2">
        <label htmlFor="catalog-search" className="sr-only">
          Cari produk
        </label>
        <input
          id="catalog-search"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Cari game atau pulsa"
          className="min-w-0 flex-1 rounded border border-line bg-surface px-4 py-2.5 text-text placeholder:text-muted"
        />
        <button type="submit" className="rounded bg-accent px-5 py-2.5 font-bold text-on-accent">
          Cari
        </button>
      </form>

      <nav aria-label="Kategori" className="mt-5 flex flex-wrap gap-2">
        <Link to={linkWith({ kategori: '' })} className={pillClass(!category)}>
          Semua
        </Link>
        {categories.map((item) => (
          <Link key={item.id} to={linkWith({ kategori: item.slug })} className={pillClass(category === item.slug)}>
            {item.name}
          </Link>
        ))}
      </nav>

      <div className="mt-8">
        {loading && <p className="text-muted">Memuat produk...</p>}
        {!loading && result.status === 'error' && (
          <p role="alert">Produk belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.</p>
        )}
        {!loading && result.status === 'ready' && result.products.length === 0 && (
          <p className="text-muted">
            Produk tidak ditemukan. Coba kata lain atau{' '}
            <Link to="/produk" className="text-accent underline">
              lihat semua produk
            </Link>
            .
          </p>
        )}
        {!loading && result.status === 'ready' && result.products.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {result.products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {totalPages > 1 && (
              <nav aria-label="Halaman" className="mt-8 flex items-center gap-4">
                {page > 1 && (
                  <button type="button" className="text-accent underline" onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.set('halaman', String(page - 1));
                    setSearchParams(next);
                  }}>
                    Sebelumnya
                  </button>
                )}
                <span className="text-sm text-muted">Halaman {page} dari {totalPages}</span>
                {page < totalPages && (
                  <button type="button" className="text-accent underline" onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.set('halaman', String(page + 1));
                    setSearchParams(next);
                  }}>
                    Berikutnya
                  </button>
                )}
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  );
}
