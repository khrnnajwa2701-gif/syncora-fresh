import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { formatRupiah } from '../../utils/format.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';
const secondaryClass = 'rounded border border-line px-3 py-1.5 text-sm hover:border-accent';

function describe(voucher) {
  if (voucher.discountType === 'PERCENT') {
    const cap = voucher.maxDiscount ? `, maksimal ${formatRupiah(voucher.maxDiscount)}` : '';
    return `Diskon ${Number(voucher.discountValue)}%${cap}`;
  }
  return `Potongan ${formatRupiah(voucher.discountValue)}`;
}

export function AdminVouchersPage() {
  const { loading, data, error, reload } = useApiData('/admin/vouchers');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function run(action) {
    setMessage('');
    try {
      await action();
      reload();
      return true;
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
      return false;
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const optional = {};
    if (form.get('maxDiscount')) optional.maxDiscount = form.get('maxDiscount');
    if (form.get('minPurchase')) optional.minPurchase = form.get('minPurchase');
    if (form.get('usageLimit')) optional.usageLimit = Number(form.get('usageLimit'));
    if (form.get('usagePerUser')) optional.usagePerUser = Number(form.get('usagePerUser'));
    setSaving(true);
    const created = await run(() =>
      api.post('/admin/vouchers', {
        code: form.get('code'),
        discountType: form.get('discountType'),
        discountValue: form.get('discountValue'),
        ...optional,
      }),
    );
    if (created) formElement.reset();
    setSaving(false);
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Voucher</h1>

      <form onSubmit={handleCreate} className="mt-6 rounded border border-line p-4">
        <h2 className="font-display text-xl font-bold">Buat voucher</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium">Kode<input name="code" required minLength={3} maxLength={50} className={inputClass} /></label>
          <label className="text-sm font-medium">
            Jenis
            <select name="discountType" className={inputClass}>
              <option value="FIXED">Potongan rupiah</option>
              <option value="PERCENT">Persen</option>
            </select>
          </label>
          <label className="text-sm font-medium">Nilai<input name="discountValue" required inputMode="decimal" pattern="\d{1,12}(\.\d{1,2})?" className={inputClass} /></label>
          <label className="text-sm font-medium">Potongan maksimal (tidak wajib)<input name="maxDiscount" inputMode="decimal" pattern="\d{1,12}(\.\d{1,2})?" className={inputClass} /></label>
          <label className="text-sm font-medium">Belanja minimum (tidak wajib)<input name="minPurchase" inputMode="decimal" pattern="\d{1,12}(\.\d{1,2})?" className={inputClass} /></label>
          <label className="text-sm font-medium">Kuota total (tidak wajib)<input name="usageLimit" type="number" min="1" className={inputClass} /></label>
          <label className="text-sm font-medium">Batas per akun (tidak wajib)<input name="usagePerUser" type="number" min="1" className={inputClass} /></label>
        </div>
        <button type="submit" disabled={saving} className="mt-3 rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">
          {saving ? 'Membuat...' : 'Buat voucher'}
        </button>
      </form>

      {message && <p role="alert" className="mt-4 text-sm font-medium">{message}</p>}
      {loading && <p className="mt-6 text-muted">Memuat voucher...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data?.vouchers.length === 0 && <p className="mt-6 text-muted">Belum ada voucher.</p>}
      {data?.vouchers.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {data.vouchers.map((voucher) => (
            <li key={voucher.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="break-all font-medium">{voucher.code}</p>
                <p className="text-sm text-muted">
                  {describe(voucher)}, terpakai {voucher.usedCount}{voucher.usageLimit ? ` dari ${voucher.usageLimit}` : ''}, {voucher.isActive ? 'aktif' : 'nonaktif'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={secondaryClass} onClick={() => run(() => api.patch(`/admin/vouchers/${voucher.id}`, { isActive: !voucher.isActive }))}>
                  {voucher.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
                <button
                  type="button"
                  className={secondaryClass}
                  onClick={() => {
                    if (window.confirm(`Hapus voucher ${voucher.code}?`)) run(() => api.delete(`/admin/vouchers/${voucher.id}`));
                  }}
                >
                  Hapus
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
