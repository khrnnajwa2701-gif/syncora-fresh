import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';

export function AdminSettingsPage() {
  const { loading, data, error, reload } = useApiData('/admin/settings');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setMessage('');
    setSaving(true);
    try {
      await api.put('/admin/settings', {
        storeName: form.get('storeName'),
        supportContact: form.get('supportContact'),
      });
      setMessage('Pengaturan disimpan.');
      reload();
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-xl">
      <h1 className="font-display text-4xl font-bold">Pengaturan</h1>
      {loading && <p className="mt-6 text-muted">Memuat pengaturan...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3">
          <label className="text-sm font-medium">
            Nama toko
            <input name="storeName" required minLength={2} maxLength={60} defaultValue={data.settings.storeName ?? 'SYNCORA'} className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            Kontak bantuan
            <input name="supportContact" maxLength={120} defaultValue={data.settings.supportContact ?? ''} className={inputClass} />
          </label>
          {message && <p role="status" className="text-sm font-medium">{message}</p>}
          <div><button type="submit" disabled={saving} className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">Simpan pengaturan</button></div>
        </form>
      )}
      <p className="mt-6 text-sm text-muted">API key NPay dan Digiflazz tidak disimpan di sini, tapi di file .env server.</p>
    </section>
  );
}
