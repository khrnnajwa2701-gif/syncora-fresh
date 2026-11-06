import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';

export function ForgotPasswordPage() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: form.get('email') });
      setMessage(data.message);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-4xl font-bold">Lupa password</h1>
      <p className="mt-3 text-sm text-muted">Masukkan email akunmu. Kami akan mengirim link untuk membuat password baru.</p>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
        <label className="text-sm font-medium">
          Email
          <input name="email" type="email" autoComplete="email" required className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm font-medium">{error}</p>}
        {message && <p role="status" className="text-sm font-medium">{message}</p>}
        <button type="submit" disabled={submitting} className="rounded bg-accent px-5 py-3 font-bold text-on-accent disabled:opacity-60">
          {submitting ? 'Memproses...' : 'Kirim link reset'}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">
        Sudah ingat? <Link to="/masuk" className="text-accent underline">Masuk</Link>
      </p>
    </section>
  );
}
