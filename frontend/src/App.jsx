import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './components/RequireAuth.jsx';
import { RequirePermission } from './components/RequirePermission.jsx';
import { RequireStaff } from './components/RequireStaff.jsx';
import { AccountLayout } from './layouts/AccountLayout.jsx';
import { AdminLayout } from './layouts/AdminLayout.jsx';
import { CustomerLayout } from './layouts/CustomerLayout.jsx';
import { ActivityLogPage } from './pages/admin/ActivityLogPage.jsx';
import { AdminDepositsPage } from './pages/admin/AdminDepositsPage.jsx';
import { AdminDigiflazzPage } from './pages/admin/AdminDigiflazzPage.jsx';
import { AdminRefundsPage } from './pages/admin/AdminRefundsPage.jsx';
import { AdminPaymentsPage } from './pages/admin/AdminPaymentsPage.jsx';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage.jsx';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage.jsx';
import { AdminReviewsPage } from './pages/admin/AdminReviewsPage.jsx';
import { AdminVouchersPage } from './pages/admin/AdminVouchersPage.jsx';
import { ReportsPage } from './pages/admin/ReportsPage.jsx';
import { CategoriesPage } from './pages/admin/CategoriesPage.jsx';
import { DashboardPage } from './pages/admin/DashboardPage.jsx';
import { ProductsPage } from './pages/admin/ProductsPage.jsx';
import { UsersPage } from './pages/admin/UsersPage.jsx';
import { AdminSupportCategoriesPage } from './pages/admin/AdminSupportCategoriesPage.jsx';
import { AdminFaqPage } from './pages/admin/AdminFaqPage.jsx';
import { AdminContentPagesPage } from './pages/admin/AdminContentPagesPage.jsx';
import { AdminBannersPage } from './pages/admin/AdminBannersPage.jsx';
import { AdminSupportTicketDetailPage } from './pages/admin/AdminSupportTicketDetailPage.jsx';
import { AdminSupportTicketsPage } from './pages/admin/AdminSupportTicketsPage.jsx';
import { AccountDashboardPage } from './pages/customer/AccountDashboardPage.jsx';
import { CatalogPage } from './pages/customer/CatalogPage.jsx';
import { CheckTransactionPage } from './pages/customer/CheckTransactionPage.jsx';
import { HomePage } from './pages/customer/HomePage.jsx';
import { FaqPage } from './pages/customer/FaqPage.jsx';
import { LoginPage } from './pages/customer/LoginPage.jsx';
import { NotificationsPage } from './pages/customer/NotificationsPage.jsx';
import { NotFoundPage } from './pages/customer/NotFoundPage.jsx';
import { OrderDetailPage } from './pages/customer/OrderDetailPage.jsx';
import { OrdersPage } from './pages/customer/OrdersPage.jsx';
import { ProfilePage } from './pages/customer/ProfilePage.jsx';
import { RegisterPage } from './pages/customer/RegisterPage.jsx';
import { ForgotPasswordPage } from './pages/customer/ForgotPasswordPage.jsx';
import { ResetPasswordPage } from './pages/customer/ResetPasswordPage.jsx';
import { WalletPage } from './pages/customer/WalletPage.jsx';
import { NewSupportTicketPage } from './pages/customer/NewSupportTicketPage.jsx';
import { SupportTicketDetailPage } from './pages/customer/SupportTicketDetailPage.jsx';
import { SupportTicketsPage } from './pages/customer/SupportTicketsPage.jsx';
import { WishlistPage } from './pages/customer/WishlistPage.jsx';
import { ContentPageView } from './pages/customer/ContentPageView.jsx';
import { useAuth } from './hooks/useAuth.js';
import { ProductDetailPage } from './pages/customer/ProductDetailPage.jsx';

// Pembeli yang sudah login memakai kerangka akun (menu samping) di semua halaman toko.
function SmartLayout() {
  const { user } = useAuth();
  return user ? <AccountLayout /> : <CustomerLayout />;
}

// Pembeli yang sudah login tidak perlu beranda publik: langsung ke dashboard.
function HomeGate() {
  const { user } = useAuth();
  return user ? <Navigate to="/akun" replace /> : <HomePage />;
}

function App() {
  return (
    <Routes>
      <Route path="admin" element={<RequireStaff><AdminLayout /></RequireStaff>}>
        <Route index element={<DashboardPage />} />
        <Route path="akun" element={<Navigate to="/admin" replace />} />
        <Route path="profil" element={<RequireAuth><ProfilePage /></RequireAuth>} />
        <Route path="cek-transaksi" element={<CheckTransactionPage />} />
        <Route path="bantuan" element={<FaqPage />} />
        <Route path="notifikasi" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
        <Route path="saldo" element={<Navigate to="/admin" replace />} />
        <Route path="pesanan" element={<RequirePermission permission="order.read"><AdminOrdersPage /></RequirePermission>} />
        <Route path="tiket" element={<RequirePermission permission="support.read"><AdminSupportTicketsPage /></RequirePermission>} />
        <Route path="tiket/:id" element={<RequirePermission permission="support.read"><AdminSupportTicketDetailPage /></RequirePermission>} />
        <Route path="kategori-bantuan" element={<RequirePermission permission="support.manage_categories"><AdminSupportCategoriesPage /></RequirePermission>} />
        <Route path="faq" element={<RequirePermission permission="faq.manage"><AdminFaqPage /></RequirePermission>} />
        <Route path="halaman" element={<RequirePermission permission="content.manage"><AdminContentPagesPage /></RequirePermission>} />
        <Route path="banner" element={<RequirePermission permission="banner.manage"><AdminBannersPage /></RequirePermission>} />
        <Route path="produk" element={<RequirePermission permission="product.read"><ProductsPage /></RequirePermission>} />
        <Route path="kategori" element={<RequirePermission permission="category.manage"><CategoriesPage /></RequirePermission>} />
        <Route path="digiflazz" element={<RequirePermission permission="provider.settings"><AdminDigiflazzPage /></RequirePermission>} />
        <Route path="refund" element={<RequirePermission permission="refund.process"><AdminRefundsPage /></RequirePermission>} />
        <Route path="pembayaran" element={<RequirePermission permission="transaction.read"><AdminPaymentsPage /></RequirePermission>} />
        <Route path="deposit" element={<RequirePermission permission="deposit.read"><AdminDepositsPage /></RequirePermission>} />
        <Route path="pengaturan" element={<RequirePermission permission="system.settings"><AdminSettingsPage /></RequirePermission>} />
        <Route path="voucher" element={<RequirePermission permission="voucher.manage"><AdminVouchersPage /></RequirePermission>} />
        <Route path="review" element={<RequirePermission permission="review.manage"><AdminReviewsPage /></RequirePermission>} />
        <Route path="laporan" element={<RequirePermission permission="report.read"><ReportsPage /></RequirePermission>} />
        <Route path="pengguna" element={<RequirePermission permission="user.read"><UsersPage /></RequirePermission>} />
        <Route path="log" element={<RequirePermission permission="activity_log.read"><ActivityLogPage /></RequirePermission>} />
      </Route>
      <Route element={<RequireAuth><AccountLayout /></RequireAuth>}>
        <Route path="akun" element={<AccountDashboardPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="notifikasi" element={<NotificationsPage />} />
        <Route path="saldo" element={<WalletPage />} />
        <Route path="pesanan" element={<OrdersPage />} />
        <Route path="pesanan/:id" element={<OrderDetailPage />} />
      </Route>
      <Route element={<SmartLayout />}>
        <Route index element={<HomeGate />} />
        <Route path="cek-transaksi" element={<CheckTransactionPage />} />
        <Route path="bantuan" element={<FaqPage />} />
        <Route path="bantuan/tiket" element={<RequireAuth><SupportTicketsPage /></RequireAuth>} />
        <Route path="bantuan/tiket/baru" element={<RequireAuth><NewSupportTicketPage /></RequireAuth>} />
        <Route path="bantuan/tiket/:id" element={<RequireAuth><SupportTicketDetailPage /></RequireAuth>} />
        <Route path="wishlist" element={<RequireAuth><WishlistPage /></RequireAuth>} />
        <Route path="halaman/:slug" element={<ContentPageView />} />
        <Route path="masuk" element={<LoginPage />} />
        <Route path="daftar" element={<RegisterPage />} />
        <Route path="lupa-password" element={<ForgotPasswordPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route path="produk" element={<CatalogPage />} />
        <Route path="produk/:slug" element={<ProductDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;













