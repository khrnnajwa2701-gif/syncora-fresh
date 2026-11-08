import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BannerStrip } from '../components/BannerStrip.jsx';
import { FooterPages } from '../components/FooterPages.jsx';
import { MaintenanceNotice } from '../components/MaintenanceNotice.jsx';
import { NotificationLink } from '../components/NotificationLink.jsx';
import { useApiData } from '../hooks/useApiData.js';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';
import { buildWhatsAppLink } from '../utils/whatsapp.js';

const navClass = ({ isActive }) =>
  `px-1 py-2 text-sm font-medium ${isActive ? 'text-accent' : 'text-muted hover:text-text'}`;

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
  const isStaff = Boolean(user && ['OWNER', 'ADMIN'].includes(user.role));
  const maintenance = publicData?.settings['maintenance.enabled'] === true && !isStaff && location.pathname !== '/masuk';

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3">
          <Link to="/" className="font-display text-2xl font-bold tracking-wide text-accent">
            SYNCORA
          </Link>
          <nav aria-label="Navigasi utama" className="flex items-center gap-4">
            <NavLink to="/" end className={navClass}>
              Beranda
            </NavLink>
            <NavLink to="/produk" className={navClass}>
              Semua produk
            </NavLink>
            <NavLink to="/cek-transaksi" className={navClass}>
              Cek transaksi
            </NavLink>
            <NavLink to="/bantuan" className={navClass}>
              Bantuan
            </NavLink>
            {user && <NotificationLink className={navClass} />}
            {user?.role === 'BUYER' && (
              <>
              <NavLink to="/akun" className={navClass}>
                Akun
              </NavLink>
              <NavLink to="/saldo" className={navClass}>
                Saldo
              </NavLink>
              <NavLink to="/wishlist" className={navClass}>
                Wishlist
              </NavLink>
              <NavLink to="/pesanan" className={navClass}>
                Pesanan saya
              </NavLink>
              </>
            )}
            {user && ['OWNER', 'ADMIN'].includes(user.role) && (
              <NavLink to="/admin" className={navClass}>
                Panel
              </NavLink>
            )}
            {user ? (
              <button type="button" onClick={logout} className="px-1 py-2 text-sm font-medium text-muted hover:text-text">
                Keluar ({user.username})
              </button>
            ) : (
              <NavLink to="/masuk" className={navClass}>
                Masuk
              </NavLink>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded border border-line px-3 py-1.5 text-sm text-text hover:border-accent"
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
      <footer className="border-t border-line">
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






