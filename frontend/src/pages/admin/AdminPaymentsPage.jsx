import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const LIMIT = 20;
const paymentLabels = {
  UNPAID: 'Belum dibayar',
  PAID: 'Lunas',
  EXPIRED: 'Kedaluwarsa',
  FAILED: 'Gagal',
  REFUNDED: 'Dikembalikan',
};
const webhookLabels = { RECEIVED: 'Diterima', PROCESSED: 'Diproses', REJECTED: 'Ditolak', FAILED: 'Gagal' };
const kindLabels = { ORDER: 'Pesanan', DEPOSIT: 'Deposit' };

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

function StatusFilter({ value, labels, onChange }) {
  return (
    <label className="mt-5 flex items-center gap-2 text-sm text-muted">
      Status
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded border border-line bg-surface px-3 py-1.5 text-text"
      >
        <option value="">Semua</option>
        {Object.entries(labels).map(([key, label]) => (
          <option key={key} value={key}>{label}</option>
        ))}
      </select>
    </label>
  );
}

function PaymentsTab({ canRecheck }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');
  const { loading, data, error, reload } = useApiData('/admin/payments', { page, limit: LIMIT, ...(status ? { status } : {}) });

  async function recheck(payment) {
    setBusyId(payment.id);
    setNotice('');
    try {
      const response = await api.post(`/admin/payments/${payment.id}/recheck`);
      setNotice(`${payment.reference}: status sekarang ${paymentLabels[response.data.payment.status]}.`);
      reload();
    } catch (failure) {
      setNotice(`${payment.reference}: ${getErrorMessage(failure)}`);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <StatusFilter value={status} labels={paymentLabels} onChange={(value) => { setStatus(value); setPage(1); }} />
      {notice && <p role="status" className="mt-4 text-sm">{notice}</p>}
      {loading && <p className="mt-6 text-muted">Memuat pembayaran...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.payments.length === 0 && <p className="mt-6 text-muted">Tidak ada pembayaran.</p>}
      {data?.payments.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.payments.map((payment) => (
            <li key={payment.id} className="flex flex-wrap justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block break-all font-medium">{payment.reference ?? '-'}</span>
                <span className="block text-sm text-muted">
                  {kindLabels[payment.kind] ?? 'Lainnya'}, dibuat {formatDateTime(payment.createdAt)}
                </span>
                {payment.status === 'UNPAID' && payment.expiresAt && (
                  <span className="block text-sm text-muted">Berlaku sampai {formatDateTime(payment.expiresAt)}</span>
                )}
                {payment.paidAt && <span className="block text-sm text-muted">Dibayar {formatDateTime(payment.paidAt)}</span>}
              </span>
              <span className="text-right">
                <span className="block font-bold text-accent">{formatRupiah(payment.chargedAmount ?? payment.amount)}</span>
                {payment.feeAmount > 0 && <span className="block text-sm text-muted">Biaya {formatRupiah(payment.feeAmount)}</span>}
                <span className="block text-sm text-muted">{paymentLabels[payment.status]}</span>
                {canRecheck && ['UNPAID', 'EXPIRED'].includes(payment.status) && (
                  <button
                    type="button"
                    disabled={busyId === payment.id}
                    onClick={() => recheck(payment)}
                    className="mt-1 text-sm text-accent underline disabled:opacity-50"
                  >
                    {busyId === payment.id ? 'Mengecek...' : 'Cek ulang'}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} total={data.pagination.total} onChange={setPage} />}
    </div>
  );
}

function WebhooksTab() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { loading, data, error } = useApiData('/admin/payments/webhooks', { page, limit: LIMIT, ...(status ? { status } : {}) });

  return (
    <div>
      <StatusFilter value={status} labels={webhookLabels} onChange={(value) => { setStatus(value); setPage(1); }} />
      {loading && <p className="mt-6 text-muted">Memuat webhook...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.webhooks.length === 0 && <p className="mt-6 text-muted">Tidak ada webhook.</p>}
      {data?.webhooks.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.webhooks.map((webhook) => (
            <li key={webhook.id} className="flex flex-wrap justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block break-all font-medium">{webhook.reference ?? 'Transaksi tidak dikenal'}</span>
                <span className="block text-sm text-muted">Diterima {formatDateTime(webhook.receivedAt)}</span>
                {!webhook.signatureValid && <span className="block text-sm font-semibold">Tanda tangan tidak valid</span>}
                {webhook.errorMessage && <span className="block text-sm text-muted">{webhook.errorMessage}</span>}
              </span>
              <span className="text-right">
                {webhook.payload.amount !== undefined && (
                  <span className="block font-bold text-accent">{formatRupiah(webhook.payload.amount)}</span>
                )}
                <span className="block text-sm text-muted">{webhookLabels[webhook.status]}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} total={data.pagination.total} onChange={setPage} />}
    </div>
  );
}

const tabClass = (active) =>
  `rounded px-4 py-2 text-sm font-medium ${active ? 'bg-surface-2 text-accent' : 'text-muted hover:text-text'}`;

export function AdminPaymentsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('payments');

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Pembayaran</h1>
      <p className="mt-2 text-muted">Pantau pembayaran QRIS dan notifikasi (webhook) dari NPay.</p>
      <div role="tablist" aria-label="Jenis data" className="mt-5 flex gap-1">
        <button type="button" role="tab" aria-selected={tab === 'payments'} onClick={() => setTab('payments')} className={tabClass(tab === 'payments')}>
          Pembayaran
        </button>
        <button type="button" role="tab" aria-selected={tab === 'webhooks'} onClick={() => setTab('webhooks')} className={tabClass(tab === 'webhooks')}>
          Webhook
        </button>
      </div>
      {tab === 'payments' ? <PaymentsTab canRecheck={user.permissions.includes('order.update')} /> : <WebhooksTab />}
    </section>
  );
}
