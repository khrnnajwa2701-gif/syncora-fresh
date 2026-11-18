import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';
import { BottomWave, FloatingIcons, Sparkle, WaveBackdrop, fadeBottom } from '../../components/Decor.jsx';

const inputClass =
  'w-full rounded-2xl border border-[#c3d5f7] bg-white/90 py-3.5 pl-12 pr-4 text-base text-[#0b2a6f] placeholder:text-[#7b8fb8] focus:border-[#2f6bff]';
const isStaff = (user) => ['OWNER', 'ADMIN'].includes(user.role);

const perks = [
  { title: 'Proses', text: 'Instan', icon: 'M13 2 4 14h6l-1 8 9-12h-6Z' },
  { title: 'Aman &', text: 'Terpercaya', icon: 'M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5Zm-1.2 13-3-3 1.4-1.4 1.6 1.6 4-4L16 9.6Z' },
  { title: 'Harga', text: 'Bersahabat', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM8.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm7 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM8 17l8-10 1.2 1L9.2 18Z' },
];

function FieldIcon({ path }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-[#5b78b5]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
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
    <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#eaf2ff] via-[#d6e5ff] to-[#b5cffd] text-[#0b2a6f] lg:min-h-[860px]">
      <WaveBackdrop />

      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-start lg:gap-8 lg:py-16">
        <div className="relative order-2 lg:order-1">
          <p className="fade-up inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-sm font-bold text-[#1d4ed8] shadow-sm">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6Z" /></svg>
            Top up game dan produk digital
          </p>
          <h1 style={{ animationDelay: '80ms' }} className="fade-up mt-5 max-w-[41rem] font-display text-4xl font-extrabold leading-[1.08] sm:text-5xl xl:text-[3.3rem]">
            Top up lebih mudah, lebih hemat di <span className="italic text-[#1d5cff]">Syncora!</span>
          </h1>
          <svg aria-hidden="true" viewBox="0 0 240 14" className="mt-1 hidden h-3.5 w-56 text-[#1d5cff] lg:block"><path d="M2 10C60 2 150 2 238 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /></svg>
          <p style={{ animationDelay: '160ms' }} className="fade-up mt-4 max-w-md text-lg font-medium text-[#34508f]">
            Proses cepat, harga terbaik, dan transaksi aman. Bayar dengan QRIS, pantau pesanan kapan saja.
          </p>
          <ul style={{ animationDelay: '240ms' }} className="fade-up mt-6 flex flex-wrap gap-x-8 gap-y-4">
            {perks.map((perk) => (
              <li key={perk.title} className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/80 text-[#1d4ed8] shadow-sm">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d={perk.icon} /></svg>
                </span>
                <span className="text-sm font-bold leading-tight">{perk.title}<br />{perk.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="fade-up relative order-1 w-full max-w-lg justify-self-center rounded-[28px] bg-white/95 p-6 shadow-[0_30px_80px_-24px_rgba(23,64,201,0.55)] sm:p-9 lg:order-2 lg:justify-self-end" style={{ animationDelay: '120ms' }}>
          <Sparkle className="absolute -right-3 -top-3 hidden h-7 w-7 text-[#2f6bff] sm:block" />
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Selamat datang!</h2>
          <p className="mt-1 text-[#34508f]">Masuk untuk melanjutkan ke Syncora</p>
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <label className="text-sm font-semibold">
              <span className="sr-only">Email atau username</span>
              <span className="relative block">
                <FieldIcon path="M3 6h18v12H3ZM3 7l9 6.500L21 7" />
                <input name="email" type="text" autoComplete="username" required placeholder="Email atau username" className={inputClass} />
              </span>
            </label>
            <label className="text-sm font-semibold">
              <span className="sr-only">Password</span>
              <span className="relative block">
                <FieldIcon path="M6 11h12v9H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3" />
                <PasswordInput name="password" autoComplete="current-password" required placeholder="Password" className={inputClass} />
              </span>
            </label>
            <div className="-mt-1 text-right text-sm">
              <Link to="/lupa-password" className="font-semibold text-[#1d4ed8] underline">Lupa password?</Link>
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-2xl bg-gradient-to-r from-[#2f7bff] to-[#1740c9] px-5 py-4 text-base font-bold text-white shadow-lg shadow-[#1d4ed8]/35 hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Masuk →'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-[#5b78b5]">
            <span className="h-px flex-1 bg-[#d3e0f7]" />
            atau lanjut dengan
            <span className="h-px flex-1 bg-[#d3e0f7]" />
          </div>
          <div className="grid gap-3">
            <button type="button" disabled title="Segera hadir" className="flex items-center justify-center gap-3 rounded-2xl border border-[#d3e0f7] bg-white px-4 py-3 text-sm font-semibold text-[#0b2a6f] opacity-70">
              <GoogleMark /> Lanjut dengan Google <span className="rounded-full bg-[#eaf2ff] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8]">Segera hadir</span>
            </button>
            <button type="button" disabled title="Segera hadir" className="flex items-center justify-center gap-3 rounded-2xl border border-[#d3e0f7] bg-white px-4 py-3 text-sm font-semibold text-[#0b2a6f] opacity-70">
              <DiscordMark /> Lanjut dengan Discord <span className="rounded-full bg-[#eaf2ff] px-2 py-0.5 text-[10px] font-bold text-[#1d4ed8]">Segera hadir</span>
            </button>
          </div>
          <p className="mt-6 text-center text-sm text-[#34508f]">
            Belum punya akun? <Link to="/daftar" className="font-bold text-[#1d4ed8] underline">Daftar sekarang</Link>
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
