import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { formatRupiah } from '../../utils/format.js';
import { formatDateTime, orderStatusLabels } from '../../utils/orderLabels.js';

function Sales() {
  const { loading, data, error } = useApiData('/admin/reports/sales');
  if (loading) return <p className="mt-6 text-muted">Memuat laporan...</p>;
  if (error) return <p role="alert" className="mt-6">{error}</p>;

  const { report } = data;
  const rows = [
    ['Pesanan berhasil', report.successfulOrders],
    ['Pendapatan', formatRupiah(report.revenue)],
    ...(report.cost === undefined ? [] : [['Modal', formatRupiah(report.cost)], ['Laba kotor', formatRupiah(report.grossProfit)]]),
    ['Potongan voucher', formatRupiah(report.discounts)],
    ['Deposit masuk', formatRupiah(report.deposits)],
    ['Refund', formatRupiah(report.refunds)],
  ];

  return (
    <>
      <p className="mt-2 text-sm text-muted">{formatDateTime(report.from)} sampai {formatDateTime(report.to)}</p>
      <dl className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label} className="card-cut bg-surface p-5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 break-words font-display text-2xl font-bold text-accent">{value}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-8 font-display text-2xl font-bold">Pesanan per status</h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {Object.entries(report.ordersByStatus).map(([status, count]) => (
          <li key={status} className="flex justify-between gap-3 py-2 text-sm">
            <span>{orderStatusLabels[status]}</span>
            <span className="font-medium">{count}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Reconciliation() {
  const { loading, data, error } = useApiData('/admin/wallets/reconciliation');
  return (
    <div className="mt-10">
      <h2 className="font-display text-2xl font-bold">Kecocokan saldo</h2>
      {loading && <p className="mt-2 text-muted">Memeriksa saldo...</p>}
      {error && <p role="alert" className="mt-2">{error}</p>}
      {data && data.mismatches.length === 0 && <p className="mt-2 text-sm">{data.checked} saldo diperiksa, semuanya cocok dengan buku besar.</p>}
      {data && data.mismatches.length > 0 && (
        <p role="alert" className="mt-2 font-medium">{data.mismatches.length} saldo tidak cocok dengan buku besar. Hentikan penyesuaian saldo dan periksa datanya.</p>
      )}
    </div>
  );
}

function ProviderPrices() {
  const { loading, data, error } = useApiData('/admin/provider/prices');
  return (
    <div className="mt-10">
      <h2 className="font-display text-2xl font-bold">Harga provider</h2>
      {loading && <p className="mt-2 text-muted">Memuat harga...</p>}
      {error && <p role="alert" className="mt-2">{error}</p>}
      {data?.items.length === 0 && <p className="mt-2 text-sm text-muted">Belum ada SKU yang dipetakan.</p>}
      {data?.items.length > 0 && (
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
      )}
    </div>
  );
}

export function ReportsPage() {
  const { user } = useAuth();
  const can = (key) => user.permissions.includes(key);

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Laporan</h1>
      <Sales />
      {can('wallet.adjust') && <Reconciliation />}
      {can('provider.settings') && <ProviderPrices />}
    </section>
  );
}
