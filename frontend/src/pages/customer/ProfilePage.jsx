import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { PasswordInput } from '../../components/PasswordInput.jsx';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2.5 text-text';
const buttonClass = 'mt-3 rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60';

export function ProfilePage() {
  const { loading, data, error, reload } = useApiData('/auth/me');
  const [phoneMessage, setPhoneMessage] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function savePhone(event) {
    event.preventDefault();
    const phone = new FormData(event.currentTarget).get('phone').trim();
    setPhoneMessage('');
    setSaving(true);
    try {
      await api.patch('/auth/profile', { phone: phone || null });
      setPhoneMessage('Nomor HP disimpan.');
      reload();
    } catch (requestError) {
      setPhoneMessage(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPasswordMessage('');
    if (form.get('newPassword') !== form.get('confirmPassword')) {
      setPasswordMessage('Ulangi password baru dengan isi yang sama.');
      return;
    }
    setSaving(true);
    try {
      const response = await api.post('/auth/change-password', {
        currentPassword: form.get('currentPassword'),
        newPassword: form.get('newPassword'),
      });
      formElement.reset();
      setPasswordMessage(response.data.message);
    } catch (requestError) {
      setPasswordMessage(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="mx-auto max-w-xl px-4 py-10 text-muted">Memuat profil...</p>;
  if (error) return <p role="alert" className="mx-auto max-w-xl px-4 py-10">{error}</p>;
  const { user } = data;

  return (
    <section className="mx-auto max-w-xl px-4 py-10">
      <h1 className="font-display text-4xl font-bold">Profil</h1>
      <dl className="mt-6 grid gap-3">
        <div><dt className="text-sm text-muted">Username</dt><dd className="font-medium">{user.username}</dd></div>
        <div><dt className="text-sm text-muted">Email</dt><dd className="break-all font-medium">{user.email}</dd></div>
      </dl>

      <form onSubmit={savePhone} className="mt-8">
        <label className="text-sm font-medium">
          Nomor HP
          <input key={user.phone ?? ''} name="phone" type="tel" defaultValue={user.phone ?? ''} className={inputClass} />
        </label>
        {phoneMessage && <p role="status" className="mt-2 text-sm font-medium">{phoneMessage}</p>}
        <button type="submit" disabled={saving} className={buttonClass}>Simpan nomor HP</button>
      </form>

      <form onSubmit={savePassword} className="mt-10 flex flex-col gap-3">
        <h2 className="font-display text-2xl font-bold">Ganti password</h2>
        <label className="text-sm font-medium">Password saat ini<PasswordInput name="currentPassword" autoComplete="current-password" required className={inputClass} /></label>
        <label className="text-sm font-medium">Password baru, minimal 8 karakter<PasswordInput name="newPassword" autoComplete="new-password" minLength={8} required className={inputClass} /></label>
        <label className="text-sm font-medium">Ulangi password baru<PasswordInput name="confirmPassword" autoComplete="new-password" minLength={8} required className={inputClass} /></label>
        {passwordMessage && <p role="status" className="text-sm font-medium">{passwordMessage}</p>}
        <div><button type="submit" disabled={saving} className={buttonClass}>Ganti password</button></div>
      </form>
    </section>
  );
}
