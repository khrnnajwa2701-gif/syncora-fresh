import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';
const primaryClass = 'rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60';
const secondaryClass = 'rounded border border-line px-3 py-1.5 text-sm hover:border-accent';

const inputOptions = [
  { key: 'userId', label: 'User ID' },
  { key: 'zoneId', label: 'Zone ID' },
  { key: 'phone', label: 'Nomor HP' },
  { key: 'destination', label: 'Nomor tujuan' },
  { key: 'voucherCode', label: 'Kode voucher' },
];

// "Asia, Europe, TW_HK_MO=TW/HK/MO" menjadi daftar pilihan. Tanpa tanda =, nilai dan tulisannya sama.
function parseZoneOptions(text) {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const eq = item.indexOf('=');
      return eq === -1 ? { value: item, label: item } : { value: item.slice(0, eq).trim(), label: item.slice(eq + 1).trim() };
    });
}

function ProductForm({ categories, onSubmit }) {
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const description = form.get('description').trim();
    const imageUrl = form.get('imageUrl').trim();
    const zoneOptions = parseZoneOptions(form.get('zoneOptions'));
    setSaving(true);
    const created = await onSubmit({
      categoryId: form.get('categoryId'),
      name: form.get('name'),
      inputFields: inputOptions
        .filter((option) => form.get(option.key))
        .map((option) =>
          option.key === 'zoneId' && zoneOptions.length > 0
            ? { key: option.key, label: 'Server', required: true, options: zoneOptions }
            : { key: option.key, label: option.label, required: true },
        ),
      ...(description ? { description } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    });
    if (created) formElement.reset();
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 rounded border border-line p-4">
      <h2 className="font-display text-xl font-bold">Tambah produk</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-sm font-medium">
          Nama produk
          <input name="name" required minLength={2} maxLength={150} className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Kategori
          <select name="categoryId" required className={inputClass}>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Alamat gambar (tidak wajib)
          <input name="imageUrl" type="url" placeholder="https://" className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Deskripsi (tidak wajib)
          <input name="description" maxLength={5000} className={inputClass} />
        </label>
      </div>
      <fieldset className="mt-3">
        <legend className="text-sm font-medium">Data yang diisi pembeli</legend>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {inputOptions.map((option) => (
            <label key={option.key} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name={option.key} />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="mt-3 block text-sm font-medium">
        Pilihan server (tidak wajib, dipakai jika Zone ID dicentang)
        <input name="zoneOptions" maxLength={600} placeholder="Asia, Europe, America, TW_HK_MO=TW/HK/MO" className={inputClass} />
      </label>
      <button type="submit" disabled={saving || categories.length === 0} className={`${primaryClass} mt-3`}>
        {saving ? 'Menambah...' : 'Tambah produk'}
      </button>
      {categories.length === 0 && <p className="mt-2 text-sm text-muted">Buat kategori aktif lebih dulu.</p>}
    </form>
  );
}

function VariantForm({ variant, submitLabel, onSubmit, showCost }) {
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    const data = { name: form.get('name'), sellingPrice: form.get('sellingPrice') };
    if (showCost) data.costPrice = form.get('costPrice');
    const saved = await onSubmit(data);
    if (saved && !variant) formElement.reset();
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-2">
      <label className="min-w-40 flex-1 text-sm font-medium">
        Nominal
        <input name="name" defaultValue={variant?.name} required maxLength={150} className={inputClass} />
      </label>
      {showCost && (
        <label className="w-32 text-sm font-medium">
          Harga modal
          <input name="costPrice" inputMode="decimal" defaultValue={variant?.costPrice} required pattern="\d{1,12}(\.\d{1,2})?" className={inputClass} />
        </label>
      )}
      <label className="w-32 text-sm font-medium">
        Harga jual
        <input name="sellingPrice" inputMode="decimal" defaultValue={variant?.sellingPrice} required pattern="\d{1,12}(\.\d{1,2})?" className={inputClass} />
      </label>
      <button type="submit" disabled={saving} className={secondaryClass}>
        {saving ? 'Menyimpan...' : submitLabel}
      </button>
    </form>
  );
}

function SkuForm({ variant, run }) {
  const current = variant.providerProducts[0]?.providerSku ?? '';

  function handleSubmit(event) {
    event.preventDefault();
    const sku = new FormData(event.currentTarget).get('sku').trim();
    run(() => api.put(`/admin/provider/variants/${variant.id}/sku`, { sku: sku || null }));
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 flex flex-wrap items-end gap-2">
      <label className="min-w-40 flex-1 text-sm font-medium">
        SKU Digiflazz
        <input key={current} name="sku" defaultValue={current} maxLength={100} className={inputClass} />
      </label>
      <button type="submit" className={secondaryClass}>Simpan SKU</button>
    </form>
  );
}

function ProductItem({ product, can, run }) {
  const base = `/admin/products/${product.id}`;
  const canSeeCost = can('cost.read');

  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold">{product.name}</h3>
          <p className="break-all text-sm text-muted">
            {product.category.name}, {product.isActive ? 'tampil di toko' : 'disembunyikan'}, pengiriman {product.fulfillmentType === 'MANUAL' ? 'manual' : 'otomatis'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('product.update') && (
            <button type="button" className={secondaryClass} onClick={() => run(() => api.patch(base, { isActive: !product.isActive }))}>
              {product.isActive ? 'Sembunyikan' : 'Tampilkan'}
            </button>
          )}
          {can('product.delete') && (
            <button
              type="button"
              className={secondaryClass}
              onClick={() => {
                if (window.confirm(`Hapus produk ${product.name}?`)) run(() => api.delete(base));
              }}
            >
              Hapus
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3">
        {can('provider.settings') && (
          <div>
            <button
              type="button"
              className={secondaryClass}
              onClick={() =>
                run(() =>
                  api.patch(`/admin/provider/products/${product.id}/fulfillment`, {
                    fulfillmentType: product.fulfillmentType === 'MANUAL' ? 'AUTOMATIC' : 'MANUAL',
                  }),
                )
              }
            >
              {product.fulfillmentType === 'MANUAL' ? 'Jadikan pengiriman otomatis' : 'Jadikan pengiriman manual'}
            </button>
          </div>
        )}
        {product.variants.length === 0 && <p className="text-sm text-muted">Belum ada nominal, jadi produk ini belum tampil di toko.</p>}
        {product.variants.map((variant) => (
          <div key={`${variant.id}-${variant.updatedAt}`} className="rounded bg-surface p-3">
            {can('product.update') ? (
              <VariantForm
                variant={variant}
                submitLabel="Simpan"
                showCost={canSeeCost}
                onSubmit={(data) => run(() => api.patch(`${base}/variants/${variant.id}`, data))}
              />
            ) : (
              <p className="text-sm">{variant.name}: {canSeeCost && <>modal {formatRupiah(variant.costPrice)}, </>}jual {formatRupiah(variant.sellingPrice)}</p>
            )}
            {can('provider.settings') && <SkuForm variant={variant} run={run} />}
            <div className="mt-2 flex flex-wrap gap-2">
              {can('product.update') && (
                <>
                  <button
                    type="button"
                    className={secondaryClass}
                    onClick={() => run(() => api.patch(`${base}/variants/${variant.id}`, { isActive: !variant.isActive }))}
                  >
                    {variant.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    className={secondaryClass}
                    onClick={() =>
                      run(() =>
                        api.patch(`${base}/variants/${variant.id}`, {
                          stockStatus: variant.stockStatus === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE',
                        }),
                      )
                    }
                  >
                    {variant.stockStatus === 'AVAILABLE' ? 'Tandai stok habis' : 'Tandai tersedia'}
                  </button>
                </>
              )}
              {can('product.delete') && (
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => {
                    if (window.confirm(`Hapus nominal ${variant.name}?`)) run(() => api.delete(`${base}/variants/${variant.id}`));
                  }}
                >
                  Hapus nominal
                </button>
              )}
            </div>
          </div>
        ))}
        {can('product.update') && canSeeCost && (
          <div className="rounded border border-dashed border-line p-3">
            <VariantForm showCost submitLabel="Tambah nominal" onSubmit={(data) => run(() => api.post(`${base}/variants`, data))} />
          </div>
        )}
      </div>
    </li>
  );
}

export function ProductsPage() {
  const { user } = useAuth();
  const products = useApiData('/admin/products');
  const categories = useApiData('/categories');
  const [message, setMessage] = useState('');
  const can = (key) => user.permissions.includes(key);

  async function run(action) {
    setMessage('');
    try {
      await action();
      products.reload();
      return true;
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
      return false;
    }
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Produk</h1>

      {can('product.create') && categories.data && (
        <ProductForm
          categories={categories.data.categories}
          onSubmit={(data) => run(() => api.post('/admin/products', data))}
        />
      )}

      {message && <p role="alert" className="mt-4 text-sm font-medium">{message}</p>}
      {products.loading && <p className="mt-6 text-muted">Memuat produk...</p>}
      {products.error && <p role="alert" className="mt-6">{products.error}</p>}
      {products.data && products.data.products.length === 0 && (
        <p className="mt-6 text-muted">Belum ada produk.</p>
      )}
      {products.data && products.data.products.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {products.data.products.map((product) => (
            <ProductItem key={product.id} product={product} can={can} run={run} />
          ))}
        </ul>
      )}
    </section>
  );
}
