import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_SIZE } from '../../utils/support.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';

function readForm(form) {
  return {
    title: form.get('title'),
    description: form.get('description'),
    linkUrl: form.get('linkUrl'),
    isActive: form.get('isActive') === 'on',
    sortOrder: Number(form.get('sortOrder') || 0),
  };
}

function checkImage(file) {
  if (!ATTACHMENT_TYPES.includes(file.type)) return 'Gambar harus JPG, PNG, atau WEBP';
  if (file.size > MAX_ATTACHMENT_SIZE) return 'Ukuran gambar maksimal 2 MB';
  return '';
}

function uploadImage(id, file) {
  return api.put(`/admin/banners/${id}/image`, file, { headers: { 'Content-Type': file.type } });
}

function BannerFields({ banner }) {
  return (
    <>
      <label className="text-sm font-medium">
        Judul
        <input name="title" required minLength={2} maxLength={120} defaultValue={banner?.title ?? ''} className={inputClass} />
      </label>
      <label className="text-sm font-medium">
        Keterangan (tidak wajib)
        <input name="description" maxLength={300} defaultValue={banner?.description ?? ''} className={inputClass} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Link tujuan (tidak wajib)
          <input name="linkUrl" maxLength={300} placeholder="/produk atau https://..." defaultValue={banner?.linkUrl ?? ''} className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Urutan tampil
          <input name="sortOrder" type="number" min={0} max={1000} defaultValue={banner?.sortOrder ?? 0} className={inputClass} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="isActive" defaultChecked={banner?.isActive ?? true} />
        Tampilkan di beranda
      </label>
    </>
  );
}

export function AdminBannersPage() {
  const { loading, data, error, reload } = useApiData('/admin/banners');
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
    const form = new FormData(formElement);
    const file = form.get('image');
    const hasFile = file instanceof File && file.size > 0;
    if (hasFile && checkImage(file)) {
      setMessage(checkImage(file));
      return;
    }
    const ok = await run(async () => {
      const { data: result } = await api.post('/admin/banners', readForm(form));
      if (hasFile) await uploadImage(result.banner.id, file);
    }, 'Banner ditambahkan.');
    if (ok) formElement.reset();
  }

  function handleUpdate(event, banner) {
    event.preventDefault();
    run(() => api.patch(`/admin/banners/${banner.id}`, readForm(new FormData(event.currentTarget))), 'Banner disimpan.');
  }

  function handleImage(event, banner) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (checkImage(file)) {
      setMessage(checkImage(file));
      return;
    }
    run(() => uploadImage(banner.id, file), 'Gambar banner diganti.');
  }

  function handleDelete(banner) {
    if (!window.confirm(`Hapus banner "${banner.title}"?`)) return;
    run(() => api.delete(`/admin/banners/${banner.id}`), 'Banner dihapus.');
  }

  return (
    <section className="max-w-3xl">
      <h1 className="font-display text-4xl font-bold">Banner</h1>
      <p className="mt-2 text-sm text-muted">Banner aktif tampil di bagian atas beranda. Ukuran gambar yang pas sekitar 1500 × 500 piksel.</p>
      {message && <p role="status" className="mt-4 text-sm font-medium">{message}</p>}
      {loading && <p className="mt-6 text-muted">Memuat banner...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}

      {data && data.banners.length === 0 && <p className="mt-6 text-muted">Belum ada banner.</p>}
      {data && data.banners.length > 0 && (
        <ul className="mt-6 flex flex-col gap-4">
          {data.banners.map((banner) => (
            <li key={`${banner.id}-${banner.updatedAt}`} className="rounded border border-line p-4">
              {banner.hasImage && (
                <img
                  src={`${api.defaults.baseURL ?? '/api'}/admin/banners/${banner.id}/image?v=${encodeURIComponent(banner.updatedAt)}`}
                  alt=""
                  className="aspect-[3/1] w-full rounded object-cover"
                />
              )}
              <details className="mt-3">
                <summary className="cursor-pointer text-sm">
                  <span className="font-medium">{banner.title}</span>
                  <span className="text-muted"> · urutan {banner.sortOrder} · {banner.isActive ? 'tampil' : 'disembunyikan'}{banner.hasImage ? '' : ' · belum ada gambar'}</span>
                </summary>
                <form onSubmit={(event) => handleUpdate(event, banner)} className="mt-3 flex flex-col gap-3">
                  <BannerFields banner={banner} />
                  <label className="text-sm font-medium">
                    {banner.hasImage ? 'Ganti gambar' : 'Pasang gambar'}
                    <input type="file" accept={ATTACHMENT_TYPES.join(',')} disabled={busy} onChange={(event) => handleImage(event, banner)} className="mt-1 block w-full text-sm text-muted" />
                  </label>
                  <div className="flex gap-3">
                    <button type="submit" disabled={busy} className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">Simpan</button>
                    <button type="button" disabled={busy} onClick={() => handleDelete(banner)} className="rounded border border-line px-4 py-2 text-sm hover:border-accent disabled:opacity-60">Hapus</button>
                  </div>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 font-display text-xl font-bold">Tambah banner</h2>
      <form onSubmit={handleCreate} className="mt-4 flex flex-col gap-3">
        <BannerFields />
        <label className="text-sm font-medium">
          Gambar (JPG, PNG, atau WEBP, maksimal 2 MB)
          <input name="image" type="file" accept={ATTACHMENT_TYPES.join(',')} className="mt-1 block w-full text-sm text-muted" />
        </label>
        <button type="submit" disabled={busy} className="self-start rounded bg-accent px-5 py-2.5 font-bold text-on-accent disabled:opacity-60">
          Tambah banner
        </button>
      </form>
    </section>
  );
}
