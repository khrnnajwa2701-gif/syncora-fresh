import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const LIMIT = 20;

export function ActivityLogPage() {
  const [page, setPage] = useState(1);
  const { loading, data, error } = useApiData('/admin/activity-logs', { page, limit: LIMIT });
  const totalPages = data ? Math.max(1, Math.ceil(data.pagination.total / LIMIT)) : 1;

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Log aktivitas</h1>
      {loading && <p className="mt-6 text-muted">Memuat log...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.logs.length === 0 && <p className="mt-6 text-muted">Belum ada aktivitas tercatat.</p>}
      {data && data.logs.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.logs.map((log) => (
            <li key={log.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3 text-sm">
              <span className="font-medium">{log.action}</span>
              <span className="text-muted">{log.actor?.username ?? 'Akun terhapus'}</span>
              <time className="text-muted" dateTime={log.createdAt}>{dateFormat.format(new Date(log.createdAt))}</time>
            </li>
          ))}
        </ul>
      )}
      {totalPages > 1 && (
        <nav aria-label="Halaman" className="mt-5 flex items-center gap-4 text-sm">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="text-accent underline disabled:opacity-50">
            Sebelumnya
          </button>
          <span className="text-muted">Halaman {page} dari {totalPages}</span>
          <button type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="text-accent underline disabled:opacity-50">
            Berikutnya
          </button>
        </nav>
      )}
    </section>
  );
}
