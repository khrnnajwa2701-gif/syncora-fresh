import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { useAuth } from '../../hooks/useAuth.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';
const primaryClass = 'rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60';
const secondaryClass = 'rounded border border-line px-3 py-1.5 text-sm hover:border-accent disabled:opacity-60';
const LIMIT = 20;

function PermissionEditor({ user, assignable, onSaved }) {
  const [selected, setSelected] = useState(new Set(user.permissions));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function toggle(key) {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
  }

  async function save() {
    setError('');
    setSaving(true);
    try {
      await api.put(`/admin/admins/${user.id}/permissions`, { permissions: [...selected] });
      onSaved();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setSaving(false);
    }
  }

  return (
    <fieldset className="mt-3 rounded border border-line p-3">
      <legend className="px-1 text-sm font-medium">Izin {user.username}</legend>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {assignable.map((key) => (
          <label key={key} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={selected.has(key)} onChange={() => toggle(key)} />
            {key}
          </label>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
      <button type="button" onClick={save} disabled={saving} className={`${primaryClass} mt-3`}>
        {saving ? 'Menyimpan...' : 'Simpan izin'}
      </button>
    </fieldset>
  );
}

function AdminForm({ onCreated }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setError('');
    setSaving(true);
    try {
      await api.post('/admin/admins', {
        username: form.get('username'),
        email: form.get('email'),
        password: form.get('password'),
      });
      formElement.reset();
      onCreated();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 rounded border border-line p-4">
      <h2 className="font-display text-xl font-bold">Buat akun Admin</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <label className="text-sm font-medium">
          Username
          <input name="username" required autoComplete="off" className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="off" className={inputClass} />
        </label>
        <label className="text-sm font-medium">
          Password, minimal 12 karakter
          <PasswordInput name="password" required minLength={12} autoComplete="new-password" className={inputClass} />
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryClass} mt-3`}>
        {saving ? 'Membuat...' : 'Buat Admin'}
      </button>
      <p className="mt-2 text-sm text-muted">Admin baru mendapat 11 izin dasar. Izinnya bisa diubah setelah akun dibuat.</p>
    </form>
  );
}

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [actionError, setActionError] = useState('');
  const can = (key) => currentUser.permissions.includes(key);
  const canSetPermissions = can('permission.manage');

  const users = useApiData('/admin/users', { page, limit: LIMIT, q: q || undefined });
  const permissions = useApiData(canSetPermissions ? '/admin/permissions' : '/health');
  const assignable = permissions.data?.permissions ?? [];
  const totalPages = users.data ? Math.max(1, Math.ceil(users.data.pagination.total / LIMIT)) : 1;

  function canChangeStatus(target) {
    if (target.id === currentUser.id || target.role === 'OWNER' || !can('user.manage')) return false;
    return target.role !== 'ADMIN' || can('admin.manage');
  }

  async function changeStatus(target) {
    setActionError('');
    try {
      await api.patch(`/admin/users/${target.id}/status`, {
        status: target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
      });
      users.reload();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    }
  }

  function handleSearch(event) {
    event.preventDefault();
    setPage(1);
    setQ(new FormData(event.currentTarget).get('q').trim());
  }

  return (
    <section>
      <h1 className="font-display text-4xl font-bold">Pengguna</h1>
      {can('admin.manage') && <AdminForm onCreated={users.reload} />}

      <form onSubmit={handleSearch} role="search" className="mt-6 flex max-w-xl gap-2">
        <label htmlFor="user-search" className="sr-only">Cari pengguna</label>
        <input id="user-search" name="q" type="search" placeholder="Cari username atau email" className="min-w-0 flex-1 rounded border border-line bg-surface px-3 py-2 text-text placeholder:text-muted" />
        <button type="submit" className={primaryClass}>Cari</button>
      </form>

      {actionError && <p role="alert" className="mt-4 text-sm font-medium">{actionError}</p>}
      {users.loading && <p className="mt-6 text-muted">Memuat pengguna...</p>}
      {users.error && <p role="alert" className="mt-6">{users.error}</p>}
      {users.data && users.data.users.length === 0 && <p className="mt-6 text-muted">Pengguna tidak ditemukan.</p>}

      {users.data && users.data.users.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {users.data.users.map((target) => (
            <li key={target.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{target.username}</p>
                  <p className="break-all text-sm text-muted">{target.email}</p>
                  <p className="text-sm text-muted">
                    {target.role}, {target.status === 'ACTIVE' ? 'aktif' : 'nonaktif'}
                    {target.role === 'ADMIN' ? `, ${target.permissions.length} izin` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {target.role === 'ADMIN' && canSetPermissions && (
                    <button type="button" className={secondaryClass} onClick={() => setEditingId(editingId === target.id ? null : target.id)}>
                      {editingId === target.id ? 'Tutup izin' : 'Atur izin'}
                    </button>
                  )}
                  {canChangeStatus(target) && (
                    <button type="button" className={secondaryClass} onClick={() => changeStatus(target)}>
                      {target.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  )}
                </div>
              </div>
              {editingId === target.id && (
                <PermissionEditor
                  user={target}
                  assignable={assignable}
                  onSaved={() => {
                    setEditingId(null);
                    users.reload();
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav aria-label="Halaman" className="mt-5 flex items-center gap-4 text-sm">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="text-accent underline disabled:opacity-50">Sebelumnya</button>
          <span className="text-muted">Halaman {page} dari {totalPages}</span>
          <button type="button" disabled={page === totalPages} onClick={() => setPage(page + 1)} className="text-accent underline disabled:opacity-50">Berikutnya</button>
        </nav>
      )}
    </section>
  );
}
