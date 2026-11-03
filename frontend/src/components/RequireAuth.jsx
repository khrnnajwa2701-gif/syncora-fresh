import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export function RequireAuth({ children }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <p className="mx-auto max-w-6xl px-4 py-10 text-muted">Memeriksa akun...</p>;
  }
  if (!user) {
    return <Navigate to="/masuk" replace state={{ from: location.pathname }} />;
  }
  return children;
}
