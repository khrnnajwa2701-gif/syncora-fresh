import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ProductReviews } from '../../components/ProductReviews.jsx';
import { VoucherField } from '../../components/VoucherField.jsx';
import { WishlistButton } from '../../components/WishlistButton.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';
import { NotFoundPage } from './NotFoundPage.jsx';

const inputModes = { phone: 'tel' };

function PurchaseForm({ product }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const idempotencyKey = useRef(null);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const destination = {};
    product.inputFields.forEach((field) => {
      const value = (form.get(field.key) ?? '').trim();
      if (value) destination[field.key] = value;
    });
    idempotencyKey.current ??= crypto.randomUUID();
    setError('');
    setSubmitting(true);
    try {
      const response = await api.post(
        '/orders',
        { paymentMethod: form.get('paymentMethod'), ...(form.get('voucherCode').trim() ? { voucherCode: form.get('voucherCode').trim() } : {}), items: [{ variantId: selectedId, destination }] },
        { headers: { 'Idempotency-Key': idempotencyKey.current } },
      );
      navigate(`/pesanan/${response.data.order.id}`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => {
        idempotencyKey.current = null;
      }}
      className="mt-8"
    >
      <fieldset>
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

      {product.inputFields.length > 0 && (
        <fieldset className="mt-6">
          <legend className="font-display text-xl font-bold">Data tujuan</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {product.inputFields.map((field) =>
              field.options?.length ? (
                <label key={field.key} className="text-sm font-medium">
                  {field.label}
                  <select
                    name={field.key}
                    required={field.required}
                    defaultValue=""
                    className="mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text"
                  >
                    <option value="">Pilih {field.label.toLowerCase()}</option>
                    {field.options.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <label key={field.key} className="text-sm font-medium">
                  {field.label}
                  <input
                    name={field.key}
                    required={field.required}
                    maxLength={60}
                    autoComplete="off"
                    inputMode={inputModes[field.key]}
                    className="mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text"
                  />
                </label>
              ),
            )}
          </div>
        </fieldset>
      )}

      <fieldset className="mt-6">
        <legend className="font-display text-xl font-bold">Metode pembayaran</legend>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          <label className="flex items-center gap-2">
            <input type="radio" name="paymentMethod" value="QRIS" defaultChecked />
            QRIS
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="paymentMethod" value="WALLET" />
            Saldo SYNCORA
          </label>
        </div>
      </fieldset>

      {user?.role === 'BUYER' && <VoucherField variantId={selectedId} />}
      {!(user?.role === 'BUYER') && <input type="hidden" name="voucherCode" value="" />}

      {error && <p role="alert" className="mt-4 text-sm font-medium">{error}</p>}

      {!user && (
        <Link to="/masuk" state={{ from: location.pathname }} className="mt-6 inline-block rounded bg-accent px-6 py-3 font-bold text-on-accent">
          Masuk untuk membeli
        </Link>
      )}
      {user?.role === 'BUYER' && (
        <button type="submit" disabled={!selectedId || submitting} className="mt-6 rounded bg-accent px-6 py-3 font-bold text-on-accent disabled:opacity-60">
          {submitting ? 'Membuat pesanan...' : 'Buat pesanan'}
        </button>
      )}
      {user && user.role !== 'BUYER' && (
        <p className="mt-6 rounded border border-line p-4 text-sm">Pembelian hanya untuk akun pembeli.</p>
      )}
    </form>
  );
}

export function ProductDetailPage() {
  const { slug } = useParams();
  const [result, setResult] = useState({ slug: null });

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
        <div className="mt-3">
          <WishlistButton productId={product.id} />
        </div>
        {product.description && <p className="mt-3 max-w-prose text-muted">{product.description}</p>}
        <PurchaseForm product={product} />
        <ProductReviews slug={product.slug} />
      </div>
    </section>
  );
}

