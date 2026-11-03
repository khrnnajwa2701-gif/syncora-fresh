import { useAuth } from '../hooks/useAuth.js';

export function RequirePermission({ permission, children }) {
  const { user } = useAuth();

  if (!user.permissions.includes(permission)) {
    return <p role="alert">Akun ini belum punya izin untuk membuka halaman ini. Minta izin ke Owner.</p>;
  }
  return children;
}
