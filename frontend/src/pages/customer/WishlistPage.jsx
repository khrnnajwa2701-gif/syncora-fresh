import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../../components/ProductCard.jsx';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';

export function WishlistPage() {
  const { loading, data, error, reload } = useApiData('/wishlist');
  const [actionError, setActionError] = useState('');

  async function remove(productId) {
    setActionError('');
    try {
      await api.delete(`/wishlist/${productId}`);
      reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    }
  }

  const available = data?.items.filter((item) => item.available) ?? [];
  const unavailable = data?.items.filter((item) => !item.available) ?? [];

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Wishlist</h1>
      {loading && <p className="mt-6 text-muted">Memuat wishlist...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {actionError && <p role="alert" className="mt-6 font-medium">{actionError}</p>}
      {data && data.items.length === 0 && (
        <p className="mt-6 text-muted">
          Belum ada produk yang disimpan. <Link to="/produk" className="text-accent underline">Lihat produk</Link>
        </p>
      )}
      {available.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {available.map((item) => (
            <li key={item.product.id} className="flex flex-col gap-2">
              <ProductCard product={item.product} />
              <button type="button" onClick={() => remove(item.product.id)} className="self-start text-sm text-accent underline">
                Hapus dari wishlist
              </button>
            </li>
          ))}
        </ul>
      )}
      {unavailable.length > 0 && (
        <>
          <h2 className="mt-10 font-display text-xl font-bold">Sedang tidak tersedia</h2>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {unavailable.map((item) => (
              <li key={item.product.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span className="font-medium">{item.product.name}</span>
                <button type="button" onClick={() => remove(item.product.id)} className="text-accent underline">
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
