import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';

export function RegisterPage() {
  const { register, status, user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'ready' && user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = form.get('phone').trim();
    setError('');
    setSubmitting(true);
    try {
      await register({
        username: form.get('username'),
        email: form.get('email'),
        password: form.get('password'),
        ...(phone ? { phone } : {}),
      });
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-4xl font-bold">Daftar</h1>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <label className="text-sm font-medium">
          Username
          <input name="username" autoComplete="username" required className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Email
          <input name="email" type="email" autoComplete="email" required className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Nomor HP (tidak wajib)
          <input name="phone" type="tel" autoComplete="tel" className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Password, minimal 8 karakter
          <PasswordInput name="password" autoComplete="new-password" minLength={8} required className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm font-medium">{error}</p>}
        <button type="submit" disabled={submitting} className="rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {submitting ? 'Memproses...' : 'Daftar'}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">
        Sudah punya akun? <Link to="/masuk" className="text-accent underline">Masuk</Link>
      </p>
    </section>
  );
}
