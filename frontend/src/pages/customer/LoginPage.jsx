import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';

// Halaman ini memakai palet biru terang sendiri (tidak ikut mode gelap/terang toko).
const inputClass =
  'mt-1.5 w-full rounded-xl border border-[#c3d5f7] bg-white px-4 py-3 text-base text-[#0b2a6f] placeholder:text-[#7b8fb8] focus:border-[#2f6bff]';
const isStaff = (user) => ['OWNER', 'ADMIN'].includes(user.role);

const perks = [
  { title: 'Bayar pakai QRIS', text: 'Satu kode untuk semua bank dan dompet digital.' },
  { title: 'Cek tanpa login', text: 'Lacak pesanan dengan nomor pesanan.' },
  { title: 'Ada yang membantu', text: 'Chat dengan admin lewat tombol di pojok layar.' },
];

function Sparkle({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 0 14.6 9.4 24 12 14.6 14.6 12 24 9.4 14.6 0 12 9.4 9.4Z" />
    </svg>
  );
}

function Gem({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M6 3h12l4 6-10 12L2 9Z" />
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
    <section className="relative isolate flex min-h-[70vh] items-center overflow-hidden bg-gradient-to-br from-[#e4eeff] via-[#cfe0ff] to-[#9dbfff] text-[#0b2a6f]">
      <div aria-hidden="true" className="absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-[#2f6bff]/30 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-32 -left-24 -z-10 h-96 w-96 rounded-full bg-[#2f6bff]/25 blur-3xl" />

      <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-4 py-10 sm:py-14 lg:grid-cols-2 lg:gap-12 lg:py-16">
        <div className="relative order-2 lg:order-1 lg:min-h-[700px]">
          <p className="inline-block rounded-full bg-white/70 px-4 py-1.5 text-sm font-bold text-[#1d4ed8]">
            Top up game dan produk digital
          </p>
          <h1 className="mt-4 max-w-xl font-display text-4xl font-bold leading-[1.1] sm:text-5xl">
            Top up lebih mudah di <span className="italic text-[#1d5cff]">Syncora</span>
          </h1>
          <p className="mt-4 max-w-md text-base text-[#34508f] sm:text-lg">
            Pilih game atau pulsa, bayar dengan QRIS, lalu pantau pesananmu kapan saja.
          </p>
          <ul className="mt-6 grid max-w-xl gap-3 sm:grid-cols-3">
            {perks.map((perk) => (
              <li key={perk.title} className="rounded-2xl bg-white/70 p-4">
                <p className="text-sm font-bold text-[#1d4ed8]">{perk.title}</p>
                <p className="mt-1 text-xs text-[#34508f]">{perk.text}</p>
              </li>
            ))}
          </ul>

          <Sparkle className="absolute -top-4 right-10 hidden h-6 w-6 text-[#2f6bff] lg:block" />
          <Sparkle className="absolute bottom-16 right-2 hidden h-8 w-8 text-white lg:block" />
          <Gem className="absolute bottom-4 right-24 hidden h-14 w-14 -rotate-12 text-[#2f6bff]/70 lg:block" />
          <Gem className="absolute bottom-20 right-48 hidden h-9 w-9 rotate-12 text-white/80 lg:block" />
          {/* Taruh gambar maskot di frontend/public/maskot.png. Kalau filenya belum ada, gambar otomatis disembunyikan. */}
          <img
            src="/maskot.png"
            alt=""
            onError={(event) => {
              event.currentTarget.style.display = 'none';
            }}
            className="absolute bottom-0 left-0 hidden h-[310px] w-auto lg:block"
          />
        </div>

        <div className="order-1 w-full max-w-md justify-self-center rounded-3xl bg-white p-6 shadow-[0_20px_60px_-20px_rgba(29,78,216,0.45)] sm:p-8 lg:order-2 lg:justify-self-end">
          <h2 className="font-display text-3xl font-bold">Selamat datang!</h2>
          <p className="mt-1 text-[#34508f]">Masuk untuk melanjutkan ke Syncora</p>
          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <label className="text-sm font-medium">
              Email atau username
              <input name="email" type="text" autoComplete="username" required placeholder="Email atau username" className={inputClass} />
            </label>
            <label className="text-sm font-medium">
              Password
              <PasswordInput name="password" autoComplete="current-password" required placeholder="Password" className={inputClass} />
            </label>
            <div className="-mt-1 text-right text-sm">
              <Link to="/lupa-password" className="font-medium text-[#1d4ed8] underline">Lupa password?</Link>
            </div>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-[#2f7bff] to-[#1d4ed8] px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-[#1d4ed8]/30 disabled:opacity-60"
            >
              {submitting ? 'Memproses...' : 'Masuk'}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-[#34508f]">
            Belum punya akun? <Link to="/daftar" className="font-bold text-[#1d4ed8] underline">Daftar sekarang</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
