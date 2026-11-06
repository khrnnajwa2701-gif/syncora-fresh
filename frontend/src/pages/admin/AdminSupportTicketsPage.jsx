import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData.js';
import { formatDateTime } from '../../utils/orderLabels.js';
import { adminStatusLabels, priorityLabels } from '../../utils/supportAdmin.js';

const LIMIT = 20;
const selectClass = 'ml-2 rounded border border-line bg-surface px-3 py-2 text-text';

export function AdminSupportTicketsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [assigned, setAssigned] = useState('');
  const [q, setQ] = useState('');
  const { data: categoryData } = useApiData('/admin/support/categories');
  const { loading, data, error } = useApiData('/admin/support/tickets', {
    page,
    limit: LIMIT,
    status: status || undefined,
    categoryId: categoryId || undefined,
    assigned: assigned || undefined,
    q: q || undefined,
  });
  const totalPages = data ? Math.max(1, Math.ceil(data.pagination.total / LIMIT)) : 1;

  function changeFilter(setter) {
    return (event) => {
      setPage(1);
      setter(event.target.value);
    };
  }

  function handleSearch(event) {
    event.preventDefault();
    setPage(1);
    setQ(new FormData(event.currentTarget).get('q').trim());
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Tiket bantuan</h1>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <form onSubmit={handleSearch} role="search" className="flex min-w-64 flex-1 gap-2">
          <label htmlFor="ticket-search" className="sr-only">Cari nomor tiket atau judul</label>
          <input id="ticket-search" name="q" type="search" placeholder="Cari nomor tiket atau judul" className="min-w-0 flex-1 rounded border border-line bg-surface px-3 py-2 text-text placeholder:text-muted" />
          <button type="submit" className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent">Cari</button>
        </form>
        <label className="text-sm font-medium">
          Status
          <select value={status} onChange={changeFilter(setStatus)} className={selectClass}>
            <option value="">Semua</option>
            {Object.entries(adminStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Kategori
          <select value={categoryId} onChange={changeFilter(setCategoryId)} className={selectClass}>
            <option value="">Semua</option>
            {categoryData?.categories.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium">
          Penugasan
          <select value={assigned} onChange={changeFilter(setAssigned)} className={selectClass}>
            <option value="">Semua</option>
            <option value="me">Ditugaskan ke saya</option>
            <option value="none">Belum ditugaskan</option>
          </select>
        </label>
      </div>

      {loading && <p className="mt-6 text-muted">Memuat tiket...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && data.tickets.length === 0 && <p className="mt-6 text-muted">Tiket tidak ditemukan.</p>}

      {data && data.tickets.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.tickets.map((ticket) => (
            <li key={ticket.id}>
              <Link to={`/admin/tiket/${ticket.id}`} className="flex flex-wrap justify-between gap-x-6 gap-y-2 py-4 hover:text-accent">
                <span className="min-w-0">
                  <span className="block font-medium">{ticket.subject}</span>
                  <span className="block break-all text-sm text-muted">
                    {ticket.ticketNumber} · {ticket.category.name} · {ticket.user.username}
                    {ticket.order ? ` · ${ticket.order.orderNumber}` : ''}
                  </span>
                  <span className="block text-sm text-muted">
                    Diperbarui {formatDateTime(ticket.updatedAt)} · {ticket.assignedAdmin ? `Ditangani ${ticket.assignedAdmin.username}` : 'Belum ditugaskan'}
                  </span>
                </span>
                <span className="text-right text-sm">
                  <span className="block font-medium">{adminStatusLabels[ticket.status]}</span>
                  <span className="block text-muted">Prioritas {priorityLabels[ticket.priority]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {data && totalPages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border border-line px-3 py-1.5 disabled:opacity-50">
            Sebelumnya
          </button>
          <span className="text-muted">Halaman {page} dari {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="rounded border border-line px-3 py-1.5 disabled:opacity-50">
            Berikutnya
          </button>
        </div>
      )}
    </section>
  );
}
