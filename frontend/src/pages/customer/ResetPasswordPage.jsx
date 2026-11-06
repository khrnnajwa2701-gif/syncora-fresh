import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';

export function ResetPasswordPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const newPassword = form.get('newPassword');
    setError('');
    if (newPassword !== form.get('confirmPassword')) {
      setError('Kedua password tidak sama');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, newPassword });
      setDone(true);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  let content;
  if (done) {
    content = (
      <p role="status" className="mt-5 text-sm font-medium">
        Password berhasil diubah. <Link to="/masuk" className="text-accent underline">Masuk sekarang</Link>
      </p>
    );
  } else if (!token) {
    content = (
      <p role="alert" className="mt-5 text-sm font-medium">
        Link reset tidak lengkap. <Link to="/lupa-password" className="text-accent underline">Minta link baru</Link>
      </p>
    );
  } else {
    content = (
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <label className="text-sm font-medium">
          Password baru
          <PasswordInput name="newPassword" autoComplete="new-password" minLength={8} maxLength={128} required className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Ulangi password baru
          <PasswordInput name="confirmPassword" autoComplete="new-password" minLength={8} maxLength={128} required className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm font-medium">{error}</p>}
        <button type="submit" disabled={submitting} className="rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {submitting ? 'Memproses...' : 'Simpan password baru'}
        </button>
      </form>
    );
  }

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-4xl font-bold">Buat password baru</h1>
      {content}
    </section>
  );
}
