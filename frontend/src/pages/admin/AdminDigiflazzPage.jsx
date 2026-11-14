import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime } from '../../utils/orderLabels.js';

const LIMIT = 20;
const modeLabels = {
  mock: 'Simulasi (mock), tidak memakai Digiflazz sungguhan',
  testing: 'Uji coba (testing), transaksi tidak diproses sungguhan',
  live: 'Langsung (live), transaksi sungguhan',
};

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

function StatusTab() {
  const { loading, data, error, reload } = useApiData('/admin/provider/balance');
  return (
    <div className="mt-6">
      {loading && <p className="text-muted">Memeriksa saldo...</p>}
      {error && <p role="alert">{error}</p>}
      {data && (
        <div className="border-y border-line py-4">
          <p className="text-sm text-muted">Saldo deposit Digiflazz</p>
          {data.ok ? (
            <p className="mt-1 font-display text-3xl font-bold text-accent">{formatRupiah(data.balance)}</p>
          ) : (
            <p role="alert" className="mt-1 font-medium">{data.error}</p>
          )}
          {data.ok && data.low && (
            <p role="alert" className="mt-2 font-medium">
              Saldo di bawah batas {formatRupiah(data.lowThreshold)}. Top up deposit Digiflazz agar pesanan otomatis tidak gagal.
            </p>
          )}
          <p className="mt-3 text-sm text-muted">Mode: {modeLabels[data.mode] ?? data.mode}</p>
          <p className="text-sm text-muted">Dicek {formatDateTime(data.checkedAt)}</p>
          <button type="button" onClick={reload} className="mt-3 text-sm text-accent underline">Periksa ulang</button>
        </div>
      )}
    </div>
  );
}

function LogsTab() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { loading, data, error } = useApiData('/admin/provider/logs', { page, limit: LIMIT, ...(status ? { status } : {}) });
  return (
    <div>
      <label className="mt-5 flex items-center gap-2 text-sm text-muted">
        Status
        <select
          value={status}
          onChange={(event) => { setStatus(event.target.value); setPage(1); }}
          className="rounded border border-line bg-surface px-3 py-1.5 text-text"
        >
          <option value="">Semua</option>
          {(data?.statuses ?? []).map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      {loading && <p className="mt-6 text-muted">Memuat log...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.logs.length === 0 && <p className="mt-6 text-muted">Belum ada log transaksi.</p>}
      {data?.logs.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.logs.map((log) => (
            <li key={log.id} className="flex flex-wrap justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block break-all font-medium">{log.orderNumber}</span>
                <span className="block text-sm text-muted">{log.productName ?? '-'}, {log.action}</span>
                {log.message && <span className="block text-sm text-muted">{log.message}</span>}
                <span className="block text-sm text-muted">{formatDateTime(log.createdAt)}</span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-medium">{log.status ?? '-'}{log.rc ? ` (RC ${log.rc})` : ''}</span>
                {log.price !== null && <span className="block text-sm text-muted">Modal {formatRupiah(log.price)}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {data && <Pagination page={page} total={data.pagination.total} onChange={setPage} />}
    </div>
  );
}

function PricesTab() {
  const { loading, data, error } = useApiData('/admin/provider/prices');
  return (
    <div className="mt-6">
      {loading && <p className="text-muted">Memuat harga...</p>}
      {error && <p role="alert">{error}</p>}
      {data?.items.length === 0 && <p className="text-muted">Belum ada SKU yang dipetakan.</p>}
      {data?.items.length > 0 && (
        <>
          <p className="text-sm text-muted">Dicek {formatDateTime(data.checkedAt)}</p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {data.items.map((item) => (
              <li key={item.variantId} className="py-3 text-sm">
                <p className="font-medium">{item.productName}, {item.variantName} ({item.sku})</p>
                <p className="text-muted">
                  Modal {formatRupiah(item.costPrice)}, jual {formatRupiah(item.sellingPrice)}, provider {item.providerPrice === null ? 'tidak ditemukan' : formatRupiah(item.providerPrice)}{item.available ? '' : ', tidak tersedia'}
                </p>
                {item.costBelowProvider && <p role="alert" className="font-medium">Modal di bawah harga provider, transaksi akan masuk tinjauan manual.</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const tabs = [
  { key: 'status', label: 'Status & saldo' },
  { key: 'logs', label: 'Log transaksi' },
  { key: 'prices', label: 'Harga & SKU' },
];
const tabClass = (active) =>
  `rounded px-4 py-2 text-sm font-medium ${active ? 'bg-surface-2 text-accent' : 'text-muted hover:text-text'}`;

export function AdminDigiflazzPage() {
  const [tab, setTab] = useState('status');
  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Digiflazz</h1>
      <p className="mt-2 text-muted">Pantau saldo deposit, log transaksi top-up, dan harga SKU dari provider.</p>
      <div role="tablist" aria-label="Bagian Digiflazz" className="mt-5 flex flex-wrap gap-1">
        {tabs.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)} className={tabClass(tab === item.key)}>
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'status' && <StatusTab />}
      {tab === 'logs' && <LogsTab />}
      {tab === 'prices' && <PricesTab />}
    </section>
  );
}
