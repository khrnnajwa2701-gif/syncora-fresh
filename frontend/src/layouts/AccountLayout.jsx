import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApiData } from '../hooks/useApiData.js';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';

const icons = {
  home: 'M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z',
  grid: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 7l12-3v3M16 14h2',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7ZM10 20a2 2 0 0 0 4 0',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19 12l2-1-2-4-2 .5-1.5-1L15 4H9l-.5 2.5-1.5 1L5 7l-2 4 2 1v2l-2 1 2 4 2-.5 1.5 1L9 20h6l.5-2.5 1.5-1 2 .5 2-4-2-1Z',
  store: 'M4 9l1-5h14l1 5M4 9v11h16V9M4 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 4 0',
  menu: 'M4 6h16M4 12h16M4 18h16',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM21 21l-5-5',
  shield: 'M12 3 4 6v5c0 5 3.4 9 8 10 4.6-1 8-5 8-10V6Z',
};

function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

const items = [
  { to: '/akun', label: 'Dashboard', icon: 'home', end: true },
  { to: '/produk', label: 'Top Up', icon: 'grid' },
  { to: '/pesanan', label: 'Riwayat Transaksi', icon: 'list' },
  { to: '/cek-transaksi', label: 'Cek Transaksi', icon: 'search' },
  { to: '/saldo', label: 'Saldo', icon: 'wallet' },
  { to: '/notifikasi', label: 'Notifikasi', icon: 'bell' },
  { to: '/bantuan', label: 'Bantuan', icon: 'help' },
  { to: '/profil', label: 'Pengaturan', icon: 'gear' },
];

const itemClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold ${
    isActive ? 'bg-gradient-to-r from-accent-strong to-accent text-on-accent shadow-md shadow-accent/30' : 'text-muted hover:bg-accent/10 hover:text-text'
  }`;

export function AccountLayout() {
  const { user, logout } = useAuth();
  // Denyut tiap 2 menit supaya server tahu pengguna ini sedang online.
  const ping = useApiData('/home/ping');
  useEffect(() => {
    const timer = setInterval(() => ping.reload?.(), 120000);
    return () => clearInterval(timer);
  }, [ping.reload]);
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const isStaff = Boolean(user && ['OWNER', 'ADMIN'].includes(user.role));
  // Halaman akun dibungkus kartu. Halaman toko (produk, bantuan, dll.) memakai tata letaknya sendiri.
  const framed = ['/pesanan', '/saldo', '/notifikasi', '/profil'].some((base) => pathname === base || pathname.startsWith(`${base}/`));
  const close = () => setOpen(false);

  const sidebar = (
    <div className="flex h-full flex-col gap-6 overflow-hidden p-5">
      <Link to="/" onClick={close} className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-accent">
        <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-lg text-on-accent">S</span>
        Syncora
      </Link>
      <nav aria-label="Menu akun" className="flex flex-col gap-1.5">
        {items.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} onClick={close} className={itemClass}>
            <Icon name={item.icon} />
            {item.label}
          </NavLink>
        ))}
        <NavLink to="/" end onClick={close} className={itemClass}>
          <Icon name="store" />
          Beranda
        </NavLink>
        {isStaff && (
          <NavLink to="/admin" onClick={close} className={itemClass}>
            <Icon name="shield" />
            Panel admin
          </NavLink>
        )}
      </nav>
      <div className="relative mt-auto hidden overflow-hidden rounded-3xl bg-surface-2 p-4 pt-5 text-center lg:block">
        <p className="text-sm font-bold text-accent">Semangat topupnya!</p>
        <img
          src="/maskot.png"
          alt=""
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
          className="mx-auto mt-2 h-28 w-auto "
        />
      </div>
    </div>
  );

  return (
    <div className="relative isolate flex min-h-screen">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-accent/10 blur-3xl" />
        <div className="absolute -bottom-32 left-1/3 h-96 w-[32rem] rounded-full bg-accent-strong/8 blur-3xl" />
      </div>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-line bg-surface lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Tutup menu" onClick={close} className="absolute inset-0 bg-black/40" />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-surface shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 shadow-sm">
            <button
              type="button"
              aria-label="Buka menu"
              aria-expanded={open}
              onClick={() => setOpen(true)}
              className="rounded-xl border border-line p-2 text-text hover:border-accent lg:hidden"
            >
              <Icon name="menu" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-bold">Halo, {user?.username}! <span aria-hidden="true">👋</span></p>
              <p className="hidden text-xs text-muted sm:block">Selamat datang kembali di Syncora</p>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-full border border-line px-3 py-1.5 text-sm text-text hover:border-accent"
            >
              {theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
            </button>
            <Link to="/notifikasi" aria-label="Notifikasi" className="rounded-full border border-line p-2 text-text hover:border-accent">
              <Icon name="bell" className="h-4 w-4" />
            </Link>
            <button type="button" onClick={logout} className="hidden items-center gap-2 rounded-full bg-accent/10 py-1 pl-1 pr-3 text-sm font-semibold text-accent hover:bg-accent/20 sm:flex">
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-on-accent">{(user?.username ?? '?').charAt(0).toUpperCase()}</span>
              Keluar
            </button>
          </div>
        </header>
        <main className="flex-1 pb-10">
          {!framed ? (
            <Outlet />
          ) : (
            <div className="mx-auto max-w-3xl px-3 pt-6 sm:px-5">
              <div
                style={{ boxShadow: '0 8px 24px -14px rgba(29, 78, 216, 0.25)' }}
                className="card-cut bg-surface"
              >
                <Outlet />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
