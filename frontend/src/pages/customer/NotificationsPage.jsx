import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { formatDateTime } from '../../utils/orderLabels.js';

export function NotificationsPage() {
  const { loading, data, error, reload } = useApiData('/notifications', { limit: 50 });

  async function readAll() {
    await api.post('/notifications/read-all');
    reload();
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-bold">Notifikasi</h1>
        {data?.unread > 0 && (
          <button type="button" onClick={readAll} className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent">
            Tandai semua sudah dibaca
          </button>
        )}
      </div>
      {loading && <p className="mt-6 text-muted">Memuat notifikasi...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.notifications.length === 0 && <p className="mt-6 text-muted">Belum ada notifikasi.</p>}
      {data?.notifications.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.notifications.map((item) => (
            <li key={item.id} className="py-4">
              <p className={item.readAt ? 'font-medium' : 'font-bold text-accent'}>{item.title}</p>
              <p className="break-all text-sm">{item.message}</p>
              <p className="mt-1 text-xs text-muted">{formatDateTime(item.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
