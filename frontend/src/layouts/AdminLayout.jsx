import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { MaintenanceBadge } from '../components/MaintenanceBadge.jsx';
import { NotificationLink } from '../components/NotificationLink.jsx';
import { useAdminBadges } from '../hooks/useAdminBadges.js';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';

const groups = [
  { label: null, items: [{ to: '/admin', label: 'Dashboard', end: true }] },
  {
    label: 'Penjualan',
    items: [
      { to: '/admin/pesanan', label: 'Pesanan', permission: 'order.read', badge: 'orders', badgeHint: 'perlu diproses manual' },
      { to: '/admin/pembayaran', label: 'Pembayaran', permission: 'transaction.read', badge: 'webhooks', badgeHint: 'webhook gagal 24 jam terakhir' },
      { to: '/admin/refund', label: 'Refund', permission: 'refund.process' },
      { to: '/admin/deposit', label: 'Deposit', permission: 'deposit.read' },
      { to: '/admin/voucher', label: 'Voucher', permission: 'voucher.manage' },
      { to: '/admin/laporan', label: 'Laporan', permission: 'report.read' },
    ],
  },
  {
    label: 'Katalog',
    items: [
      { to: '/admin/produk', label: 'Produk', permission: 'product.read' },
      { to: '/admin/kategori', label: 'Kategori', permission: 'category.manage' },
      { to: '/admin/digiflazz', label: 'Digiflazz', permission: 'provider.settings' },
    ],
  },
  {
    label: 'Dukungan',
    items: [
      { to: '/admin/tiket', label: 'Tiket bantuan', permission: 'support.read', badge: 'tickets', badgeHint: 'menunggu balasan' },
      { to: '/admin/kategori-bantuan', label: 'Kategori bantuan', permission: 'support.manage_categories' },
      { to: '/admin/faq', label: 'FAQ', permission: 'faq.manage' },
      { to: '/admin/review', label: 'Review', permission: 'review.manage' },
    ],
  },
  {
    label: 'Konten',
    items: [
      { to: '/admin/halaman', label: 'Halaman konten', permission: 'content.manage' },
      { to: '/admin/banner', label: 'Banner', permission: 'banner.manage' },
    ],
  },
  {
    label: 'Sistem',
    items: [
      { to: '/admin/pengguna', label: 'Pengguna', permission: 'user.read' },
      { to: '/admin/pengaturan', label: 'Pengaturan', permission: 'system.settings' },
      { to: '/admin/log', label: 'Log aktivitas', permission: 'activity_log.read' },
    ],
  },
];

const menuClass = ({ isActive }) =>
  `flex items-center justify-between rounded px-3 py-2 text-sm font-medium ${isActive ? 'bg-surface-2 text-accent' : 'text-muted hover:text-text'}`;

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const badges = useAdminBadges();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || user.permissions.includes(item.permission)),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-surface p-4 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between">
          <div>
            <Link to="/admin" className="font-display text-2xl font-bold tracking-wide text-accent">
              SYNCORA
            </Link>
            <p className="mt-1 text-sm text-muted">Panel {user.role === 'OWNER' ? 'Owner' : 'Admin'}</p>
          </div>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="menu-panel"
            onClick={() => setMenuOpen((current) => !current)}
            className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent md:hidden"
          >
            {menuOpen ? 'Tutup' : 'Menu'}
          </button>
        </div>
        <nav id="menu-panel" aria-label="Menu panel" className={`${menuOpen ? 'block' : 'hidden'} mt-5 md:block`}>
          {visibleGroups.map((group) => (
            <div key={group.label ?? 'utama'} className="mb-4">
              {group.label && (
                <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted">{group.label}</p>
              )}
              <div className="flex flex-col gap-1">
                {group.items.map((item) => (
                  <NavLink key={item.to} to={item.to} end={item.end} className={menuClass} onClick={closeMenu}>
                    {item.label}
                    {item.badge && badges[item.badge] > 0 && (
                      <>
                        <span aria-hidden="true" className="ml-2 rounded-full bg-accent px-2 text-xs font-semibold text-on-accent">
                          {badges[item.badge] > 99 ? '99+' : badges[item.badge]}
                        </span>
                        <span className="sr-only">
                          , {badges[item.badge]} {item.badgeHint}
                        </span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
          <div className="mb-1 border-t border-line pt-4">
            <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted">Akun saya</p>
            <div className="flex flex-col gap-1">
              <NotificationLink to="/admin/notifikasi" className={menuClass} />
              <NavLink to="/admin/profil" className={menuClass} onClick={closeMenu}>
                Profil
              </NavLink>
            </div>
          </div>
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-end gap-3 border-b border-line px-4 py-3">
          <MaintenanceBadge />
          <Link to="/" className="text-sm text-muted hover:text-text">
            Lihat toko
          </Link>
          <button type="button" onClick={toggleTheme} className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent">
            {theme === 'dark' ? 'Mode terang' : 'Mode gelap'}
          </button>
          <button type="button" onClick={logout} className="text-sm text-muted hover:text-text">
            Keluar ({user.username})
          </button>
        </header>
        <main className="flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}







