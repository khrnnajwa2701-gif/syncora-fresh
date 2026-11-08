import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';

function readForm(form) {
  return {
    title: form.get('title'),
    category: form.get('category'),
    content: form.get('content'),
    isPublished: form.get('isPublished') === 'on',
    sortOrder: Number(form.get('sortOrder') || 0),
  };
}

function FaqFields({ faq }) {
  return (
    <>
      <label className="text-sm font-medium">
        Judul / pertanyaan
        <input name="title" required minLength={5} maxLength={200} defaultValue={faq?.title ?? ''} className={inputClass} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Kategori
          <input name="category" required minLength={2} maxLength={60} list="faq-categories" defaultValue={faq?.category ?? ''} className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Urutan tampil
          <input name="sortOrder" type="number" min={0} max={10000} defaultValue={faq?.sortOrder ?? 0} className={inputClass} />
        </label>
      </div>
      <label className="text-sm font-medium">
        Isi jawaban
        <textarea name="content" required minLength={5} maxLength={5000} rows={4} defaultValue={faq?.content ?? ''} className={inputClass} />
      </label>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="isPublished" defaultChecked={faq?.isPublished ?? true} />
        Tampilkan di Pusat Bantuan
      </label>
    </>
  );
}

export function AdminFaqPage() {
  const { loading, data, error, reload } = useApiData('/admin/faqs');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(request, success) {
    setMessage('');
    setBusy(true);
    try {
      await request();
      setMessage(success);
      reload();
      return true;
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const ok = await run(() => api.post('/admin/faqs', readForm(new FormData(formElement))), 'FAQ ditambahkan.');
    if (ok) formElement.reset();
  }

  function handleUpdate(event, faq) {
    event.preventDefault();
    run(() => api.patch(`/admin/faqs/${faq.id}`, readForm(new FormData(event.currentTarget))), 'FAQ disimpan.');
  }

  function handleDelete(faq) {
    if (!window.confirm(`Hapus FAQ "${faq.title}"?`)) return;
    run(() => api.delete(`/admin/faqs/${faq.id}`), 'FAQ dihapus.');
  }

  const categories = [...new Set((data?.faqs ?? []).map((item) => item.category))];

  return (
    <section className="max-w-3xl">
      <h1 className="font-display text-4xl font-bold">FAQ</h1>
      <p className="mt-2 text-sm text-muted">FAQ yang ditampilkan muncul di Pusat Bantuan dan bisa dicari pembeli.</p>
      <datalist id="faq-categories">
        {categories.map((item) => <option key={item} value={item} />)}
      </datalist>
      {message && <p role="status" className="mt-4 text-sm font-medium">{message}</p>}
      {loading && <p className="mt-6 text-muted">Memuat FAQ...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}

      {data && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.faqs.map((faq) => (
            <li key={`${faq.id}-${faq.updatedAt}`} className="py-3">
              <details>
                <summary className="cursor-pointer text-sm">
                  <span className="font-medium">{faq.title}</span>
                  <span className="text-muted"> · {faq.category} · urutan {faq.sortOrder}{faq.isPublished ? '' : ' · disembunyikan'}</span>
                </summary>
                <form onSubmit={(event) => handleUpdate(event, faq)} className="mt-3 flex flex-col gap-3">
                  <FaqFields faq={faq} />
                  <div className="flex gap-3">
                    <button type="submit" disabled={busy} className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">Simpan</button>
                    <button type="button" disabled={busy} onClick={() => handleDelete(faq)} className="rounded border border-line px-4 py-2 text-sm hover:border-accent disabled:opacity-60">Hapus</button>
                  </div>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-display text-xl font-bold">Tambah FAQ</h2>
      <form onSubmit={handleCreate} className="mt-4 flex flex-col gap-3">
        <FaqFields />
        <button type="submit" disabled={busy} className="self-start rounded bg-accent px-5 py-2.5 font-bold text-on-accent disabled:opacity-60">
          Tambah FAQ
        </button>
      </form>
    </section>
  );
}
