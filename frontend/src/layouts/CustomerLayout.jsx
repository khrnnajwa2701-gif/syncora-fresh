import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AccountMenu } from '../components/AccountMenu.jsx';
import { BannerStrip } from '../components/BannerStrip.jsx';
import { FooterPages } from '../components/FooterPages.jsx';
import { MaintenanceNotice } from '../components/MaintenanceNotice.jsx';
import { NotificationLink } from '../components/NotificationLink.jsx';
import { useApiData } from '../hooks/useApiData.js';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';
import { accountItems } from '../utils/accountItems.js';
import { buildWhatsAppLink } from '../utils/whatsapp.js';

const navClass = ({ isActive }) =>
  `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${isActive ? 'bg-accent/10 text-accent' : 'text-muted hover:text-text'}`;

function NavIcon({ d }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

export function CustomerLayout() {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { data: publicData } = useApiData('/public/settings');
  const storeName = publicData?.settings.storeName ?? 'SYNCORA';
  const contact = publicData?.settings.supportContact;
  const whatsappLink = buildWhatsAppLink(publicData?.settings);
  const whatsappName = publicData?.settings['support.whatsapp.display_name'] || 'Admin SYNCORA';
  const operatingHours = publicData?.settings['support.operating_hours'];
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const isStaff = Boolean(user && ['OWNER', 'ADMIN'].includes(user.role));
  const isAuthPage = location.pathname === '/masuk';
  const maintenance = publicData?.settings['maintenance.enabled'] === true && !isStaff && location.pathname !== '/masuk';

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-2xl border border-line bg-surface/60 px-4 py-2.5 shadow-[0_10px_30px_-14px_rgba(29,78,216,0.4)] backdrop-blur-md">
          <Link to="/" className="flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight text-accent">
            <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-lg text-on-accent">S</span>
            Syncora
          </Link>
          <div className="flex items-center gap-2 md:hidden">
            <button
              type="button"
              aria-label="Ganti tema"
              onClick={toggleTheme}
              className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold text-text hover:border-accent"
            >
              {theme === 'dark' ? 'Terang' : 'Gelap'}
            </button>
          <button
            type="button"
            aria-label="Buka menu"
            aria-expanded={menuOpen}
            aria-controls="menu-utama"
            onClick={() => setMenuOpen((current) => !current)}
            className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold text-text hover:border-accent"
          >
            {menuOpen ? 'Tutup' : 'Menu'}
          </button>
          </div>
          <nav
            id="menu-utama"
            aria-label="Navigasi utama"
            className={`${menuOpen ? 'flex' : 'hidden'} w-full flex-col items-start gap-2 md:flex md:w-auto md:flex-row md:items-center md:gap-4`}
          >
            {user && (
              <>
                <NavLink to="/" end className={navClass} onClick={closeMenu}>
                  <NavIcon d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z" />
                  Beranda
                </NavLink>
                <NavLink to="/produk" className={navClass} onClick={closeMenu}>
                  <NavIcon d="M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z" />
                  Semua produk
                </NavLink>
                <NavLink to="/cek-transaksi" className={navClass} onClick={closeMenu}>
                  <NavIcon d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5v4l3 2" />
                  Cek transaksi
                </NavLink>
                <NavLink to="/bantuan" className={navClass} onClick={closeMenu}>
                  <NavIcon d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .900-1 1.700M12 17h.01" />
                  Bantuan
                </NavLink>
              </>
            )}
            {user && <NotificationLink className={navClass} />}
            {user ? (
              <>
                <div className="hidden md:block">
                  <AccountMenu user={user} onLogout={logout} />
                </div>
                <div className="flex w-full flex-col items-start gap-2 border-t border-line pt-2 md:hidden">
                  {accountItems(user.role).map((item) => (
                    <NavLink key={item.to} to={item.to} className={navClass} onClick={closeMenu}>
                      {item.label}
                    </NavLink>
                  ))}
                  <button type="button" onClick={logout} className="px-1 py-2 text-sm font-medium text-muted hover:text-text">
                    Keluar ({user.username})
                  </button>
                </div>
              </>
            ) : (
              <>
                <Link
                  to="/masuk"
                  onClick={closeMenu}
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-accent-strong to-accent px-5 py-2 text-sm font-semibold text-on-accent shadow-md shadow-accent/30 hover:brightness-110"
                >
                  <NavIcon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0" />
                  Masuk / Daftar
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden rounded-full border border-line px-3 py-1.5 text-sm text-text hover:border-accent md:inline-block"
            >
              {theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
            </button>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        {maintenance ? (
          <MaintenanceNotice message={publicData.settings['maintenance.message']} />
        ) : (
          <>
            {location.pathname === '/' && <BannerStrip />}
            <Outlet />
          </>
        )}
      </main>
      <footer className={isAuthPage ? '' : 'mt-8 border-t border-line bg-surface/70'}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted">
          <p>{storeName}, toko produk digital.{contact ? ` Bantuan: ${contact}` : null}</p>
          <FooterPages />
          {whatsappLink && (
            <a href={whatsappLink} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">
              WhatsApp {whatsappName}{operatingHours ? ` (${operatingHours})` : ''}
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}






