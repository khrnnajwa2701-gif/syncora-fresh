import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const labels = { PENDING: 'Menunggu', PAID: 'Masuk', EXPIRED: 'Kedaluwarsa', FAILED: 'Gagal' };
const LIMIT = 20;

export function AdminDepositsPage() {
  const [page, setPage] = useState(1);
  const { loading, data, error } = useApiData('/admin/deposits', { page, limit: LIMIT });
  const totalPages = data ? Math.max(1, Math.ceil(data.pagination.total / LIMIT)) : 1;

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Deposit</h1>
      {loading && <p className="mt-6 text-muted">Memuat deposit...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.deposits.length === 0 && <p className="mt-6 text-muted">Belum ada deposit.</p>}
      {data?.deposits.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.deposits.map((deposit) => (
            <li key={deposit.id} className="flex flex-wrap justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block break-all font-medium">{deposit.depositNumber}</span>
                <span className="block text-sm text-muted">{deposit.user.username}, {formatDateTime(deposit.createdAt)}</span>
              </span>
              <span className="text-right">
                <span className="block font-bold text-accent">{formatRupiah(deposit.amount)}</span>
                <span className="block text-sm text-muted">{labels[deposit.status]}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {totalPages > 1 && (
        <nav aria-label="Halaman" className="mt-5 flex items-center gap-4 text-sm">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="text-accent underline disabled:opacity-50">Sebelumnya</button>
          <span className="text-muted">Halaman {page} dari {totalPages}</span>
          <button type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="text-accent underline disabled:opacity-50">Berikutnya</button>
        </nav>
      )}
    </section>
  );
}
