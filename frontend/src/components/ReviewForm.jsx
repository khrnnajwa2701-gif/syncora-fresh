import { useState } from 'react';
import { useApiData } from '../hooks/useApiData.js';
import { api } from '../services/api.js';
import { getErrorMessage } from '../utils/apiError.js';

export function ReviewForm({ item }) {
  const { loading, data, reload } = useApiData('/reviews/mine');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (loading || !data) return null;
  if (data.orderItemIds.includes(item.id)) {
    return <p className="mt-3 text-sm text-muted">Terima kasih, review kamu sudah dikirim dan menunggu persetujuan.</p>;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const comment = form.get('comment').trim();
    setError('');
    setSaving(true);
    try {
      await api.post('/reviews', {
        orderItemId: item.id,
        rating: Number(form.get('rating')),
        ...(comment ? { comment } : {}),
      });
      reload();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 rounded border border-line p-4">
      <h2 className="font-display text-xl font-bold">Beri review</h2>
      <label className="mt-3 block text-sm font-medium">
        Nilai
        <select name="rating" defaultValue="5" className="ml-2 rounded border border-line bg-surface px-3 py-2 text-text">
          {[5, 4, 3, 2, 1].map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </label>
      <label className="mt-3 block text-sm font-medium">
        Komentar (tidak wajib)
        <textarea name="comment" rows="3" maxLength={1000} className="mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text" />
      </label>
      {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
      <button type="submit" disabled={saving} className="mt-3 rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">
        {saving ? 'Mengirim...' : 'Kirim review'}
      </button>
    </form>
  );
}
