import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const labels = { PENDING: 'Menunggu', APPROVED: 'Ditampilkan', HIDDEN: 'Disembunyikan' };

export function AdminReviewsPage() {
  const [status, setStatus] = useState('PENDING');
  const { loading, data, error, reload } = useApiData('/admin/reviews', { status: status || undefined, limit: 50 });
  const [message, setMessage] = useState('');

  async function update(id, next) {
    setMessage('');
    try {
      await api.patch(`/admin/reviews/${id}`, { status: next });
      reload();
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
    }
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Review</h1>
      <label className="mt-6 block text-sm font-medium">
        Status
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="ml-2 rounded border border-line bg-surface px-3 py-2 text-text">
          <option value="">Semua</option>
          {Object.entries(labels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      {message && <p role="alert" className="mt-4 text-sm font-medium">{message}</p>}
      {loading && <p className="mt-6 text-muted">Memuat review...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.reviews.length === 0 && <p className="mt-6 text-muted">Tidak ada review.</p>}
      {data?.reviews.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.reviews.map((review) => (
            <li key={review.id} className="py-4">
              <p className="font-medium">{review.product.name}, {review.rating} dari 5</p>
              <p className="text-sm text-muted">{review.user.username}, {formatDateTime(review.createdAt)}, {labels[review.status]}</p>
              {review.comment && <p className="mt-1 max-w-prose whitespace-pre-line break-words text-sm">{review.comment}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {review.status !== 'APPROVED' && (
                  <button type="button" className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent" onClick={() => update(review.id, 'APPROVED')}>Tampilkan</button>
                )}
                {review.status !== 'HIDDEN' && (
                  <button type="button" className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent" onClick={() => update(review.id, 'HIDDEN')}>Sembunyikan</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
