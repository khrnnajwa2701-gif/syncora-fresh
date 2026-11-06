import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';
const isStaff = (user) => ['OWNER', 'ADMIN'].includes(user.role);

export function LoginPage() {
  const { login, status, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'ready' && user) {
    return <Navigate to={isStaff(user) ? '/admin' : '/'} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await login({ email: form.get('email'), password: form.get('password') });
      const target = location.state?.from;
      navigate(target ?? (isStaff(loggedIn) ? '/admin' : '/'), { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-4xl font-bold">Masuk</h1>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <label className="text-sm font-medium">
          Email atau username
          <input name="email" type="text" autoComplete="username" required className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Password
          <PasswordInput name="password" autoComplete="current-password" required className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm font-medium">{error}</p>}
        <button type="submit" disabled={submitting} className="rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {submitting ? 'Memproses...' : 'Masuk'}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">
        Belum punya akun? <Link to="/daftar" className="text-accent underline">Daftar</Link>
      </p>
      <p className="mt-2 text-sm text-muted">
        <Link to="/lupa-password" className="text-accent underline">Lupa password?</Link>
      </p>
    </section>
  );
}

