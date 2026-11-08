import { Link, NavLink, Outlet } from 'react-router-dom';
import { MaintenanceBadge } from '../components/MaintenanceBadge.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';

const menu = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/pesanan', label: 'Pesanan', permission: 'order.read' },
  { to: '/admin/tiket', label: 'Tiket bantuan', permission: 'support.read' },
  { to: '/admin/kategori-bantuan', label: 'Kategori bantuan', permission: 'support.manage_categories' },
  { to: '/admin/faq', label: 'FAQ', permission: 'faq.manage' },
  { to: '/admin/halaman', label: 'Halaman konten', permission: 'content.manage' },
  { to: '/admin/banner', label: 'Banner', permission: 'banner.manage' },
  { to: '/admin/produk', label: 'Produk', permission: 'product.read' },
  { to: '/admin/kategori', label: 'Kategori', permission: 'category.manage' },
  { to: '/admin/deposit', label: 'Deposit', permission: 'deposit.read' },
  { to: '/admin/voucher', label: 'Voucher', permission: 'voucher.manage' },
  { to: '/admin/review', label: 'Review', permission: 'review.manage' },
  { to: '/admin/laporan', label: 'Laporan', permission: 'report.read' },
  { to: '/admin/pengguna', label: 'Pengguna', permission: 'user.read' },
  { to: '/admin/pengaturan', label: 'Pengaturan', permission: 'system.settings' },
  { to: '/admin/log', label: 'Log aktivitas', permission: 'activity_log.read' },
];

const menuClass = ({ isActive }) =>
  `rounded px-3 py-2 text-sm font-medium ${isActive ? 'bg-surface-2 text-accent' : 'text-muted hover:text-text'}`;

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-surface p-4 md:border-b-0 md:border-r">
        <Link to="/admin" className="font-display text-2xl font-bold tracking-wide text-accent">
          SYNCORA
        </Link>
        <p className="mt-1 text-sm text-muted">Panel {user.role === 'OWNER' ? 'Owner' : 'Admin'}</p>
        <nav aria-label="Menu panel" className="mt-5 flex flex-wrap gap-1 md:flex-col">
          {menu.filter((item) => !item.permission || user.permissions.includes(item.permission)).map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={menuClass}>
              {item.label}
            </NavLink>
          ))}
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







