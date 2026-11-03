import { useState } from 'react';
import { api } from '../services/api.js';
import { getErrorMessage } from '../utils/apiError.js';
import { formatRupiah } from '../utils/format.js';

export function VoucherField({ variantId }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function check() {
    setError('');
    setResult(null);
    try {
      const { data } = await api.post('/vouchers/preview', { code: code.trim(), variantId });
      setResult(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }

  return (
    <fieldset className="mt-6">
      <legend className="font-display text-xl font-bold">Voucher (tidak wajib)</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="min-w-40 flex-1 text-sm font-medium">
          <span className="sr-only">Kode voucher</span>
          <input
            name="voucherCode"
            value={code}
            maxLength={50}
            autoComplete="off"
            placeholder="Kode voucher"
            onChange={(event) => {
              setCode(event.target.value);
              setResult(null);
              setError('');
            }}
            className="w-full rounded border border-line bg-surface px-3 py-2.5 text-text placeholder:text-muted"
          />
        </label>
        <button type="button" disabled={!variantId || code.trim().length < 3} onClick={check} className="rounded border border-line px-4 py-2 text-sm hover:border-accent disabled:opacity-60">
          Cek voucher
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
      {result && (
        <p className="mt-2 text-sm" aria-live="polite">
          Potongan {formatRupiah(result.discount)}, total menjadi <strong className="text-accent">{formatRupiah(result.total)}</strong>.
        </p>
      )}
    </fieldset>
  );
}
