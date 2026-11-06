import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';

export function AdminSupportCategoriesPage() {
  const { loading, data, error, reload } = useApiData('/admin/support/categories');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(request) {
    setActionError('');
    setBusy(true);
    try {
      await request();
      reload();
      return true;
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const created = await run(() => api.post('/admin/support/categories', {
      name: form.get('name'),
      slug: form.get('slug'),
      description: form.get('description') || undefined,
      requiresOrder: form.get('requiresOrder') === 'on',
    }));
    if (created) formElement.reset();
  }

  function update(category, body) {
    return run(() => api.patch(`/admin/support/categories/${category.id}`, body));
  }

  return (
    <section className="max-w-3xl">
      <h1 className="font-display text-4xl font-bold">Kategori bantuan</h1>
      <p className="mt-2 text-sm text-muted">
        Kategori yang dinonaktifkan tidak muncul di form tiket, tapi tiket lamanya tetap tersimpan.
      </p>
      {actionError && <p role="alert" className="mt-4 text-sm font-medium">{actionError}</p>}
      {loading && <p className="mt-6 text-muted">Memuat kategori...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}

      {data && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.categories.map((category) => (
            <li key={category.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 text-sm">
              <span className="min-w-0">
                <span className="block font-medium">{category.name}</span>
                <span className="block text-muted">{category.slug} · {category._count.tickets} tiket</span>
              </span>
              <span className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={category.isActive} disabled={busy} onChange={(event) => update(category, { isActive: event.target.checked })} />
                  Aktif
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={category.requiresOrder} disabled={busy} onChange={(event) => update(category, { requiresOrder: event.target.checked })} />
                  Wajib pesanan
                </label>
                <label className="flex items-center gap-2">
                  Urutan
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    defaultValue={category.sortOrder}
                    disabled={busy}
                    onBlur={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isInteger(value) && value !== category.sortOrder) update(category, { sortOrder: value });
                    }}
                    className="w-20 rounded border border-line bg-surface px-2 py-1 text-text"
                  />
                </label>
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-display text-xl font-bold">Tambah kategori</h2>
      <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Nama
          <input name="name" required minLength={2} maxLength={100} className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Slug
          <input name="slug" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="contoh: voucher-game" className={inputClass} />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Keterangan (tidak wajib)
          <input name="description" maxLength={500} className={inputClass} />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="requiresOrder" />
          Wajib memilih pesanan
        </label>
        <button type="submit" disabled={busy} className="justify-self-start rounded bg-accent px-5 py-2.5 font-bold text-on-accent disabled:opacity-60 sm:col-start-1">
          Tambah kategori
        </button>
      </form>
    </section>
  );
}
