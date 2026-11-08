import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';

export function AdminContentPagesPage() {
  const { loading, data, error, reload } = useApiData('/admin/pages');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function handleSave(event, page) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setMessage('');
    setBusy(true);
    try {
      await api.patch(`/admin/pages/${page.slug}`, {
        title: form.get('title'),
        body: form.get('body'),
        isPublished: form.get('isPublished') === 'on',
      });
      setMessage(`${form.get('title')} disimpan.`);
      reload();
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-3xl">
      <h1 className="font-display text-4xl font-bold">Halaman konten</h1>
      <p className="mt-2 text-sm text-muted">
        Halaman yang ditampilkan muncul sebagai link di bagian bawah toko. Tulis isinya sendiri sesuai data toko yang sebenarnya.
      </p>
      {message && <p role="status" className="mt-4 text-sm font-medium">{message}</p>}
      {loading && <p className="mt-6 text-muted">Memuat halaman...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && (
        <ul className="mt-6 flex flex-col gap-4">
          {data.pages.map((page) => (
            <li key={`${page.slug}-${page.updatedAt}`} className="rounded border border-line p-4">
              <details>
                <summary className="cursor-pointer">
                  <span className="font-medium">{page.title}</span>
                  <span className="text-sm text-muted">
                    {' '}· {page.isPublished ? 'ditampilkan' : 'disembunyikan'} · diperbarui {formatDateTime(page.updatedAt)}
                  </span>
                </summary>
                <form onSubmit={(event) => handleSave(event, page)} className="mt-4 flex flex-col gap-3">
                  <label className="text-sm font-medium">
                    Judul
                    <input name="title" required minLength={2} maxLength={120} defaultValue={page.title} className={inputClass} />
                  </label>
                  <label className="text-sm font-medium">
                    Isi halaman
                    <textarea name="body" maxLength={50000} rows={12} defaultValue={page.body} className={inputClass} />
                    <span className="mt-1 block text-xs font-normal text-muted">Teks biasa. Pisahkan paragraf dengan satu baris kosong.</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" name="isPublished" defaultChecked={page.isPublished} />
                    Tampilkan di toko
                  </label>
                  <div className="flex flex-wrap items-center gap-4">
                    <button type="submit" disabled={busy} className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">
                      Simpan
                    </button>
                    {page.isPublished && (
                      <Link to={`/halaman/${page.slug}`} target="_blank" className="text-sm text-accent underline">Lihat halaman</Link>
                    )}
                  </div>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
