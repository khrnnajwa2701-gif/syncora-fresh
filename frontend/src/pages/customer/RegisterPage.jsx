import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';
import { BottomWave, FloatingIcons, Sparkle, WaveBackdrop, fadeBottom } from '../../components/Decor.jsx';

const inputClass =
  'w-full rounded-2xl border border-line bg-surface/90 py-3 pl-11 pr-4 text-[15px] sm:py-3.5 sm:pl-12 sm:text-base text-text placeholder:text-muted focus:border-accent';

const perks = [
  { title: 'Proses', text: 'Instan', icon: 'M13 3 5 13.500h6L10 21l8-10.500h-6Z' },
  { title: 'Aman &', text: 'Terpercaya', icon: 'M12 3 5 6v5.500c0 4.300 3 7.800 7 9.500 4-1.700 7-5.200 7-9.500V6ZM9 12l2.200 2.200L15.500 10' },
  { title: 'Harga', text: 'Bersahabat', icon: 'M18.500 5.500 5.500 18.500M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM16 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z' },
];

function FieldIcon({ path }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-5 w-5 sm:left-4 -translate-y-1/2 text-muted transition-colors group-focus-within:text-accent" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

function FocusLine() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-5 bottom-0 z-10 h-[3px] origin-left scale-x-0 rounded-full bg-accent transition-transform duration-300 group-focus-within:scale-x-100" />
  );
}

const ICONS = {
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0',
  mail: 'M3 6h18v12H3ZM3 7l9 6.500L21 7',
  phone: 'M7 3h3l1.500 4-2 1.300a11 11 0 0 0 5.200 5.200l1.300-2L21 13v3a2 2 0 0 1-2 2A15 15 0 0 1 5 5a2 2 0 0 1 2-2Z',
  lock: 'M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
};

function Field({ label, icon, children }) {
  return (
    <label className="text-sm font-semibold">
      <span className="sr-only">{label}</span>
      <span className="group relative block">
        <FieldIcon path={ICONS[icon]} />
        {children}
        <FocusLine />
      </span>
    </label>
  );
}

export function RegisterPage() {
  const { register, status, user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'ready' && user) return <Navigate to="/akun" replace />;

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
      navigate('/akun', { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSubmitting(false);
    }
  }

  return (
    <section className="relative isolate overflow-hidden text-text lg:min-h-[860px]">
      <WaveBackdrop />

      <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-6 sm:px-6 sm:py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-8 lg:py-16">
        <div className="relative order-2 lg:order-1">
          <p className="fade-up inline-flex items-center gap-2 rounded-full bg-surface/70 px-4 py-1.5 text-sm font-bold text-accent shadow-sm">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 3 5 13.500h6L10 21l8-10.500h-6Z" /></svg>
            Bergabung dengan Syncora
          </p>
          <h1 style={{ animationDelay: '80ms' }} className="fade-up mt-5 max-w-[41rem] font-display text-3xl font-extrabold leading-[1.08] sm:text-5xl xl:text-[3.3rem]">
            Buat akun, mulai top up di <span className="italic text-accent">Syncora!</span>
          </h1>
          <svg aria-hidden="true" viewBox="0 0 240 14" className="mt-1 hidden h-3.5 w-56 text-accent lg:block"><path d="M2 10C60 2 150 2 238 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
          <p style={{ animationDelay: '160ms' }} className="fade-up mt-4 max-w-md text-lg font-medium text-muted">
            Pantau semua pesananmu di satu tempat. Cukup isi beberapa data, lalu kamu siap top up.
          </p>
          <ul style={{ animationDelay: '240ms' }} className="fade-up mt-6 flex flex-wrap gap-x-8 gap-y-4">
            {perks.map((perk) => (
              <li key={perk.title} className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface/70 text-accent shadow-sm">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={perk.icon} /></svg>
                </span>
                <span className="text-sm font-bold leading-tight">{perk.title}<br />{perk.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="fade-up relative order-1 w-full max-w-lg justify-self-center rounded-[28px] bg-surface/95 p-5 shadow-[0_30px_80px_-24px_rgba(23,64,201,0.55)] sm:p-9 lg:order-2 lg:justify-self-end" style={{ animationDelay: '120ms' }}>
          <Sparkle className="absolute -right-3 -top-3 hidden h-7 w-7 text-accent sm:block" />
          <h2 className="font-display text-2xl font-extrabold sm:text-4xl">Buat akun baru</h2>
          <p className="mt-1 text-sm text-muted sm:text-base">Daftar untuk mulai top up di Syncora</p>
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:mt-6 sm:gap-4">
            <Field label="Username" icon="user">
              <input name="username" autoComplete="username" required placeholder="Username" className={inputClass} />
            </Field>
            <Field label="Email" icon="mail">
              <input name="email" type="email" autoComplete="email" required placeholder="Email" className={inputClass} />
            </Field>
            <Field label="Nomor HP (tidak wajib)" icon="phone">
              <input name="phone" type="tel" autoComplete="tel" placeholder="Nomor HP (tidak wajib)" className={inputClass} />
            </Field>
            <Field label="Password, minimal 8 karakter" icon="lock">
              <PasswordInput name="password" autoComplete="new-password" minLength={8} required placeholder="Password (minimal 8 karakter)" className={inputClass} />
            </Field>
            {error && <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-500">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-2xl bg-gradient-to-r from-[#2f7bff] to-[#1740c9] px-5 py-3 text-base font-bold text-white shadow-lg shadow-[#1d4ed8]/35 hover:brightness-110 disabled:opacity-60 sm:py-4"
            >
              {submitting ? 'Memproses...' : 'Daftar →'}
            </button>
          </form>
          <p className="mt-4 text-center text-sm text-muted sm:mt-6">
            Sudah punya akun? <Link to="/masuk" className="font-bold text-accent underline">Masuk</Link>
          </p>
        </div>
      </div>

      <FloatingIcons className="bottom-[3%] left-[24%] hidden h-[330px] w-[330px] lg:block" />
      <img
        src="/maskot.png"
        alt=""
        style={fadeBottom}
        onError={(event) => {
          event.currentTarget.style.display = 'none';
        }}
        className="float-slow pointer-events-none absolute -bottom-8 -left-6 hidden h-[420px] w-auto lg:block"
      />
      <BottomWave />
    </section>
  );
}
