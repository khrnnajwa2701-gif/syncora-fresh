import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../services/api.js';
import { formatRupiah } from '../../utils/format.js';
import { NotFoundPage } from './NotFoundPage.jsx';

export function ProductDetailPage() {
  const { slug } = useParams();
  const [result, setResult] = useState({ slug: null });
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let active = true;
    api
      .get(`/products/${encodeURIComponent(slug)}`)
      .then((response) => {
        if (active) setResult({ slug, status: 'ready', product: response.data.product });
      })
      .catch((error) => {
        if (active) setResult({ slug, status: error.response?.status === 404 ? 'missing' : 'error' });
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (result.slug !== slug) {
    return <p className="mx-auto max-w-6xl px-4 py-10 text-muted">Memuat produk...</p>;
  }
  if (result.status === 'missing') return <NotFoundPage />;
  if (result.status === 'error') {
    return (
      <p role="alert" className="mx-auto max-w-6xl px-4 py-10">
        Produk belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.
      </p>
    );
  }

  const { product } = result;
  const inputLabels = product.inputFields.map((field) => field.label).join(', ');

  return (
    <section className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1fr_2fr]">
      <div className="card-cut flex aspect-square items-center justify-center bg-surface-2">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden="true" className="font-display text-8xl font-bold text-accent">
            {product.name.replace(/^\[Contoh\]\s*/, '').charAt(0)}
          </span>
        )}
      </div>

      <div>
        <Link to={`/produk?kategori=${product.category.slug}`} className="text-sm text-accent underline">
          {product.category.name}
        </Link>
        <h1 className="mt-2 font-display text-4xl font-bold">{product.name}</h1>
        {product.description && <p className="mt-3 max-w-prose text-muted">{product.description}</p>}

        <fieldset className="mt-8">
          <legend className="font-display text-xl font-bold">Pilih nominal</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {product.variants.map((variant) => {
              const available = variant.stockStatus === 'AVAILABLE';
              const selected = selectedId === variant.id;
              return (
                <label
                  key={variant.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded border p-4 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                    selected ? 'border-accent bg-surface-2' : 'border-line bg-surface'
                  } ${available ? '' : 'cursor-not-allowed opacity-60'}`}
                >
                  <input
                    type="radio"
                    name="variant"
                    value={variant.id}
                    disabled={!available}
                    checked={selected}
                    onChange={() => setSelectedId(variant.id)}
                    className="sr-only"
                  />
                  <span className="font-medium">{variant.name}</span>
                  <span className={available ? 'font-bold text-accent' : 'text-sm text-muted'}>
                    {available ? formatRupiah(variant.sellingPrice) : 'Stok habis'}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {inputLabels && <p className="mt-6 text-sm text-muted">Data yang dibutuhkan saat membeli: {inputLabels}.</p>}
        <p className="mt-6 rounded border border-line p-4 text-sm">Pembelian belum tersedia.</p>
      </div>
    </section>
  );
}
