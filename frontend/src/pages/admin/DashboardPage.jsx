import { useAuth } from '../../hooks/useAuth.js';

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Dashboard</h1>
      <p className="mt-3 text-muted">Masuk sebagai {user.username}, dengan {user.permissions.length} izin.</p>
    </section>
  );
}
