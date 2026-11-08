import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApiData } from '../hooks/useApiData.js';
import { useAuth } from '../hooks/useAuth.js';
import { api } from '../services/api.js';
import { getErrorMessage } from '../utils/apiError.js';

const buttonClass = 'rounded border border-line px-4 py-2 text-sm font-medium hover:border-accent disabled:opacity-60';

function WishlistToggle({ productId }) {
  const { data, reload } = useApiData('/wishlist');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saved = data?.items.some((item) => item.product.id === productId) ?? false;

  async function toggle() {
    setError('');
    setBusy(true);
    try {
      if (saved) {
        await api.delete(`/wishlist/${productId}`);
      } else {
        await api.put(`/wishlist/${productId}`);
      }
      reload();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={toggle} disabled={busy || !data} aria-pressed={saved} className={buttonClass}>
        <span aria-hidden="true" className="text-accent">{saved ? '♥' : '♡'}</span>{' '}
        {saved ? 'Tersimpan di wishlist' : 'Simpan ke wishlist'}
      </button>
      {error && <span role="alert" className="text-xs font-medium">{error}</span>}
    </span>
  );
}

export function WishlistButton({ productId }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return (
      <Link to="/masuk" state={{ from: location.pathname }} className={buttonClass}>
        <span aria-hidden="true" className="text-accent">♡</span> Simpan ke wishlist
      </Link>
    );
  }
  if (user.role !== 'BUYER') {
    return null;
  }
  return <WishlistToggle productId={productId} />;
}
