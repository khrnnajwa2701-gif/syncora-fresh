import { useState } from 'react';
import { useApiData } from '../../hooks/useApiData.js';
import { api } from '../../services/api.js';
import { getErrorMessage } from '../../utils/apiError.js';
import { buildWhatsAppLink } from '../../utils/whatsapp.js';

const inputClass = 'mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-text';

export function AdminSettingsPage() {
  const { loading, data, error, reload } = useApiData('/admin/settings');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setMessage('');
    setSaving(true);
    try {
      await api.put('/admin/settings', {
        storeName: form.get('storeName'),
        supportContact: form.get('supportContact'),
        'support.ticket.enabled': form.get('ticketEnabled') === 'on',
        'support.whatsapp.enabled': form.get('whatsappEnabled') === 'on',
        'support.whatsapp.number': form.get('whatsappNumber'),
        'support.whatsapp.display_name': form.get('whatsappName'),
        'support.whatsapp.welcome_message': form.get('whatsappMessage'),
        'support.operating_hours': form.get('operatingHours'),
        'maintenance.enabled': form.get('maintenanceEnabled') === 'on',
        'maintenance.message': form.get('maintenanceMessage'),
      });
      setMessage('Pengaturan disimpan.');
      reload();
    } catch (requestError) {
      setMessage(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="max-w-xl">
      <h1 className="font-display text-4xl font-bold">Pengaturan</h1>
      {loading && <p className="mt-6 text-muted">Memuat pengaturan...</p>}
      {error && <p role="alert" className="mt-6">{error}</p>}
      {data && (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-3">
          <label className="text-sm font-medium">
            Nama toko
            <input name="storeName" required minLength={2} maxLength={60} defaultValue={data.settings.storeName ?? 'SYNCORA'} className={inputClass} />
          </label>
          <label className="text-sm font-medium">
            Kontak lain (teks bebas, tidak wajib)
            <input name="supportContact" maxLength={120} defaultValue={data.settings.supportContact ?? ''} className={inputClass} />
          </label>
          <fieldset className="mt-4 flex flex-col gap-3 rounded border border-line p-4">
            <legend className="px-1 font-display text-lg font-bold">Customer Support</legend>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="ticketEnabled" defaultChecked={data.settings['support.ticket.enabled'] !== false} />
              Tiket bantuan aktif
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="whatsappEnabled" defaultChecked={data.settings['support.whatsapp.enabled'] === true} />
              Tampilkan tombol WhatsApp resmi
            </label>
            <label className="text-sm font-medium">
              Nomor WhatsApp resmi toko
              <input name="whatsappNumber" inputMode="tel" maxLength={20} placeholder="081234567890" defaultValue={data.settings['support.whatsapp.number'] ?? ''} className={inputClass} />
              <span className="mt-1 block text-xs font-normal text-muted">Pakai nomor khusus toko, bukan nomor pribadi. Disimpan otomatis dalam format 62...</span>
            </label>
            <label className="text-sm font-medium">
              Nama kontak
              <input name="whatsappName" required minLength={2} maxLength={60} defaultValue={data.settings['support.whatsapp.display_name'] ?? 'Admin SYNCORA'} className={inputClass} />
            </label>
            <label className="text-sm font-medium">
              Pesan pembuka
              <textarea name="whatsappMessage" required minLength={5} maxLength={300} rows={3} defaultValue={data.settings['support.whatsapp.welcome_message'] ?? 'Halo Admin SYNCORA, saya membutuhkan bantuan.'} className={inputClass} />
              <span className="mt-1 block text-xs font-normal text-muted">Nomor tiket, nomor pesanan, dan kategori ditambahkan otomatis kalau pembeli membuka WhatsApp dari halaman tiket atau pesanan.</span>
            </label>
            <label className="text-sm font-medium">
              Jam layanan (tidak wajib)
              <input name="operatingHours" maxLength={120} placeholder="Setiap hari 08.00-22.00 WIB" defaultValue={data.settings['support.operating_hours'] ?? ''} className={inputClass} />
            </label>
            {buildWhatsAppLink({ ...data.settings, 'support.whatsapp.enabled': true }) && (
              <a href={buildWhatsAppLink({ ...data.settings, 'support.whatsapp.enabled': true })} target="_blank" rel="noopener noreferrer" className="text-sm text-accent underline">
                Coba buka link WhatsApp yang tersimpan
              </a>
            )}
            <p className="text-xs text-muted">Tombol ini memakai link resmi wa.me. Percakapan WhatsApp tidak tersambung otomatis ke tiket.</p>
          </fieldset>
          <fieldset className="mt-4 flex flex-col gap-3 rounded border border-line p-4">
            <legend className="px-1 font-display text-lg font-bold">Maintenance mode</legend>
            <p className="text-xs text-muted">
              Saat aktif, toko tertutup untuk pengunjung dan pembeli. Owner dan admin tetap bisa masuk dan memakai panel. Pembayaran yang sedang berjalan tetap diproses.
            </p>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" name="maintenanceEnabled" defaultChecked={data.settings['maintenance.enabled'] === true} />
              Tutup toko sementara (maintenance)
            </label>
            <label className="text-sm font-medium">
              Pesan untuk pengunjung (tidak wajib)
              <textarea name="maintenanceMessage" maxLength={300} rows={2} placeholder="Contoh: Sedang upgrade sistem, kembali jam 22.00 WIB." defaultValue={data.settings['maintenance.message'] ?? ''} className={inputClass} />
            </label>
          </fieldset>
          {message && <p role="status" className="text-sm font-medium">{message}</p>}
          <div><button type="submit" disabled={saving} className="rounded bg-accent px-4 py-2 text-sm font-bold text-on-accent disabled:opacity-60">Simpan pengaturan</button></div>
        </form>
      )}
      <p className="mt-6 text-sm text-muted">API key NPay dan Digiflazz tidak disimpan di sini, tapi di file .env server.</p>
    </section>
  );
}
