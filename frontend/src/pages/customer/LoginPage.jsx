import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';
import { BottomWave, FloatingIcons, Sparkle, WaveBackdrop, fadeBottom } from '../../components/Decor.jsx';

const inputClass =
  'w-full rounded-2xl border border-line bg-surface/90 py-3 pl-11 pr-4 text-[15px] sm:py-3.5 sm:pl-12 sm:text-base text-text placeholder:text-muted focus:border-accent';
const isStaff = (user) => ['OWNER', 'ADMIN'].includes(user.role);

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

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
      <path fill="#4285F4" d="M22 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.6a4.8 4.8 0 0 1-2.1 3.1v2.6h3.4c2-1.8 3.1-4.5 3.1-7.5Z" />
      <path fill="#34A853" d="M12 22.5c2.8 0 5.2-.9 6.9-2.5l-3.4-2.6c-.9.6-2.1 1-3.5 1-2.7 0-5-1.8-5.800-4.300H2.700v2.700A10.500 10.500 0 0 0 12 22.500Z" />
      <path fill="#FBBC05" d="M6.200 14.100a6.300 6.300 0 0 1 0-4.200V7.200H2.700a10.500 10.500 0 0 0 0 9.600Z" />
      <path fill="#EA4335" d="M12 5.700c1.500 0 2.800.5 3.900 1.500l2.900-2.900A10.400 10.400 0 0 0 12 1.500 10.500 10.500 0 0 0 2.700 7.200l3.500 2.700C7 7.500 9.300 5.700 12 5.700Z" />
    </svg>
  );
}

function DiscordMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="#5865F2">
      <path d="M19.700 5.300A17 17 0 0 0 15.500 4l-.5 1a15.800 15.800 0 0 0-6 0L8.500 4a17 17 0 0 0-4.200 1.300C1.700 9.200 1 13 1.300 16.800a17 17 0 0 0 5.200 2.600l1.100-1.800a11 11 0 0 1-1.700-.8l.4-.3a12 12 0 0 0 10.400 0l.4.300c-.5.300-1.100.6-1.700.8l1.100 1.800a17 17 0 0 0 5.200-2.600c.4-4.400-.7-8.200-3-11.500ZM8.700 14.500c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2Zm6.600 0c-1 0-1.800-.9-1.800-2s.8-2 1.800-2 1.800.9 1.800 2-.8 2-1.800 2Z" />
    </svg>
  );
}

export function LoginPage() {
  const { login, status, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'ready' && user) {
    return <Navigate to={isStaff(user) ? '/admin' : '/akun'} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await login({ email: form.get('email'), password: form.get('password') });
      const target = location.state?.from;
      navigate(target ?? (isStaff(loggedIn) ? '/admin' : '/akun'), { replace: true });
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
            Top up game dan produk digital
          </p>
          <h1 style={{ animationDelay: '80ms' }} className="fade-up mt-5 max-w-[41rem] font-display text-3xl sm:text-4xl font-extrabold leading-[1.08] sm:text-5xl xl:text-[3.3rem]">
            Top up lebih mudah, lebih hemat di <span className="italic text-accent">Syncora!</span>
          </h1>
          <svg aria-hidden="true" viewBox="0 0 240 14" className="mt-1 hidden h-3.5 w-56 text-accent lg:block"><path d="M2 10C60 2 150 2 238 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
          <p style={{ animationDelay: '160ms' }} className="fade-up mt-4 max-w-md text-lg font-medium text-muted">
            Proses cepat, harga terbaik, dan transaksi aman. Bayar dengan QRIS, pantau pesanan kapan saja.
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
          <h2 className="font-display text-2xl font-extrabold sm:text-4xl">Selamat datang!</h2>
          <p className="mt-1 text-sm text-muted sm:text-base">Masuk untuk melanjutkan ke Syncora</p>
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:mt-6 sm:gap-4">
            <label className="text-sm font-semibold">
              <span className="sr-only">Email atau username</span>
              <span className="group relative block">
                <FieldIcon path="M3 6h18v12H3ZM3 7l9 6.500L21 7" />
                <input name="email" type="text" autoComplete="username" required placeholder="Email atau username" className={inputClass} />
                <FocusLine />
              </span>
            </label>
            <label className="text-sm font-semibold">
              <span className="sr-only">Password</span>
              <span className="group relative block">
                <FieldIcon path="M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />
                <PasswordInput name="password" autoComplete="current-password" required placeholder="Password" className={inputClass} />
                <FocusLine />
              </span>
            </label>
            <div className="-mt-1 text-right text-sm">
              <Link to="/lupa-password" className="font-semibold text-accent underline">Lupa password?</Link>
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm font-medium text-red-500">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-2xl bg-gradient-to-r from-[#2f7bff] to-[#1740c9] px-5 py-3 text-base font-bold text-white sm:py-4 shadow-lg shadow-[#1d4ed8]/35 hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Masuk →'}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs sm:my-5 text-muted">
            <span className="h-px flex-1 bg-line" />
            atau lanjut dengan
            <span className="h-px flex-1 bg-line" />
          </div>
          <div className="grid gap-2 sm:gap-3">
            <button type="button" disabled title="Segera hadir" className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2.5 text-[13px] font-semibold sm:gap-3 sm:px-4 sm:py-3 sm:text-sm text-text opacity-70">
              <GoogleMark /> Lanjut dengan Google <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-accent">Segera hadir</span>
            </button>
            <button type="button" disabled title="Segera hadir" className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2.5 text-[13px] font-semibold sm:gap-3 sm:px-4 sm:py-3 sm:text-sm text-text opacity-70">
              <DiscordMark /> Lanjut dengan Discord <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-accent">Segera hadir</span>
            </button>
          </div>
          <p className="mt-4 text-center text-sm text-muted sm:mt-6">
            Belum punya akun? <Link to="/daftar" className="font-bold text-accent underline">Daftar sekarang</Link>
          </p>
        </div>
      </div>

      <FloatingIcons className="bottom-[3%] left-[24%] hidden h-[330px] w-[330px] lg:block" />
      {/* Maskot Sora: frontend/public/maskot.png. Kalau tidak ada, gambar disembunyikan. */}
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
