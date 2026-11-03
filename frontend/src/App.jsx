import { Route, Routes } from 'react-router-dom';
import { CustomerLayout } from './layouts/CustomerLayout.jsx';
import { CatalogPage } from './pages/customer/CatalogPage.jsx';
import { HomePage } from './pages/customer/HomePage.jsx';
import { NotFoundPage } from './pages/customer/NotFoundPage.jsx';
import { ProductDetailPage } from './pages/customer/ProductDetailPage.jsx';

function App() {
  return (
    <Routes>
      <Route element={<CustomerLayout />}>
        <Route index element={<HomePage />} />
        <Route path="produk" element={<CatalogPage />} />
        <Route path="produk/:slug" element={<ProductDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;

