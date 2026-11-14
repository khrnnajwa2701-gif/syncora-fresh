import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const LIMIT = 20;
const statusLabels = { PENDING: 'Menunggu', COMPLETED: 'Selesai', FAILED: 'Gagal' };

function Pagination({ page, total, onChange }) {
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Halaman" className="mt-5 flex items-center gap-4 text-sm">
      <button type="button" disabled={page === 1} onClick={() => onChange(page - 1)} className="text-accent underline disabled:opacity-50">
        Sebelumnya
      </button>
      <span className="text-muted">Halaman {page} dari {totalPages}</span>
      <button type="button" disabled={page === totalPages} onClick={() => onChange(page + 1)} className="text-accent underline disabled:opacity-50">
        Berikutnya
      </button>
    </nav>
  );
}

export function AdminRefundsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { loading, data, error } = useApiData('/admin/refunds', { page, limit: LIMIT, ...(status ? { status } : {}) });

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Refund</h1>
      <p className="mt-2 text-muted">Riwayat pengembalian dana ke saldo pembeli, otomatis maupun manual.</p>

      {data && (
        <div className="mt-5 border-y border-line py-4">
          <p className="text-sm text-muted">Total dikembalikan</p>
          <p className="mt-1 font-display text-3xl font-bold text-accent">{formatRupiah(data.summary.completedAmount)}</p>
          <p className="mt-1 text-sm text-muted">
            {data.summary.completedCount} refund selesai
            {data.summary.byStatus.PENDING > 0 && `, ${data.summary.byStatus.PENDING} menunggu`}
            {data.summary.byStatus.FAILED > 0 && `, ${data.summary.byStatus.FAILED} gagal`}
          </p>
        </div>
      )}

      <label className="mt-5 flex items-center gap-2 text-sm text-muted">
        Status
        <select
          value={status}
          onChange={(event) => { setStatus(event.target.value); setPage(1); }}
          className="rounded border border-line bg-surface px-3 py-1.5 text-text"
        >
          <option value="">Semua</option>
          {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>

      {loading && <p className="mt-6 text-muted">Memuat refund...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.refunds.length === 0 && <p className="mt-6 text-muted">Belum ada refund.</p>}
      {data?.refunds.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.refunds.map((refund) => (
            <li key={refund.id} className="flex flex-wrap justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block break-all font-medium">{refund.orderNumber}</span>
                <span className="block text-sm text-muted">Pembeli {refund.username}</span>
                {refund.reason && <span className="block text-sm text-muted">{refund.reason}</span>}
                <span className="block text-sm text-muted">
                  Dibuat {formatDateTime(refund.createdAt)}
                  {refund.completedAt && `, selesai ${formatDateTime(refund.completedAt)}`}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-bold text-accent">{formatRupiah(refund.amount)}</span>
                <span className="block text-sm text-muted">{statusLabels[refund.status]}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} total={data.pagination.total} onChange={setPage} />}
    </section>
  );
}
