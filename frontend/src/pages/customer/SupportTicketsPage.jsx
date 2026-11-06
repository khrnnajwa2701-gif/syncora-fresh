import { Link } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData.js';
import { formatDateTime } from '../../utils/orderLabels.js';
import { supportStatusLabels } from '../../utils/support.js';

export function SupportTicketsPage() {
  const { loading, data, error } = useApiData('/support/tickets', { limit: 50 });

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl font-bold">Tiket saya</h1>
        <Link to="/bantuan/tiket/baru" className="rounded bg-accent px-4 py-2.5 text-sm font-bold text-on-accent">
          Buat tiket
        </Link>
      </div>
      {loading && <p className="mt-6 text-muted">Memuat tiket...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.tickets.length === 0 && (
        <p className="mt-6 text-muted">Belum ada tiket bantuan.</p>
      )}
      {data && data.tickets.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.tickets.map((ticket) => (
            <li key={ticket.id}>
              <Link to={`/bantuan/tiket/${ticket.id}`} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-4 hover:text-accent">
                <span className="min-w-0">
                  <span className="block font-medium">{ticket.subject}</span>
                  <span className="block break-all text-sm text-muted">{ticket.ticketNumber} · {ticket.category.name}</span>
                  <span className="block text-sm text-muted">Diperbarui {formatDateTime(ticket.updatedAt)}</span>
                </span>
                <span className="text-right text-sm font-medium">{supportStatusLabels[ticket.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
