import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';
const primaryClass = 'rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60';
const secondaryClass = 'rounded border border-line px-3 py-1.5 text-sm hover:border-accent';

export function CategoriesPage() {
  const { loading, data, error, reload } = useApiData('/admin/categories');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function run(action) {
    setMessage('');
    try {
      await action();
      reload();
      return true;
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
      return false;
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    const created = await run(() =>
      api.post('/admin/categories', {
        name: form.get('name'),
        sortOrder: Number(form.get('sortOrder') || 0),
      }),
    );
    if (created) formElement.reset();
    setSaving(false);
  }

  function handleRename(category) {
    const name = window.prompt('Nama kategori baru', category.name);
    if (name && name.trim() !== category.name) {
      run(() => api.patch(`/admin/categories/${category.id}`, { name }));
    }
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Kategori</h1>

      <form onSubmit={handleCreate} className="mt-6 flex flex-wrap items-end gap-3 rounded border border-line p-4">
        <label className="min-w-48 flex-1 text-sm font-medium">
          Nama kategori
          <input name="name" required minLength={2} maxLength={100} className={inputClass} />
        </label>
        <label className="w-28 text-sm font-medium">
          Urutan
          <input name="sortOrder" type="number" min="0" defaultValue="0" className={inputClass} />
        </label>
        <button type="submit" disabled={saving} className={primaryClass}>
          {saving ? 'Menambah...' : 'Tambah kategori'}
        </button>
      </form>

      {message && <p role="alert" className="mt-4 text-sm font-medium">{message}</p>}
      {loading && <p className="mt-6 text-muted">Memuat kategori...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.categories.length === 0 && <p className="mt-6 text-muted">Belum ada kategori. Tambahkan yang pertama lewat form di atas.</p>}

      {data && data.categories.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.categories.map((category) => (
            <li key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium">{category.name}</p>
                <p className="break-all text-sm text-muted">
                  {category.slug}, {category.isActive ? 'tampil di toko' : 'disembunyikan'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondaryClass} onClick={() => handleRename(category)}>
                  Ubah nama
                </button>
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => run(() => api.patch(`/admin/categories/${category.id}`, { isActive: !category.isActive }))}
                >
                  {category.isActive ? 'Sembunyikan' : 'Tampilkan'}
                </button>
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => {
                    if (window.confirm(`Hapus kategori ${category.name}?`)) {
                      run(() => api.delete(`/admin/categories/${category.id}`));
                    }
                  }}
                >
                  Hapus
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
