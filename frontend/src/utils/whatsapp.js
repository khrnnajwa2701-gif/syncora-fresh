// Membuat tautan click-to-chat resmi wa.me. Ini bukan WhatsApp Business API:
// percakapan di WhatsApp tidak tersambung otomatis ke sistem tiket.
export function buildWhatsAppLink(settings, { ticketNumber, orderNumber, category } = {}) {
  if (!settings || settings['support.whatsapp.enabled'] !== true) return null;
  const number = String(settings['support.whatsapp.number'] ?? '');
  if (!/^62\d{8,13}$/.test(number)) return null;

  const lines = [settings['support.whatsapp.welcome_message'] || 'Halo Admin SYNCORA, saya membutuhkan bantuan.'];
  const details = [
    ticketNumber && `Nomor Tiket: ${ticketNumber}`,
    orderNumber && `Nomor Order: ${orderNumber}`,
    category && `Kategori: ${category}`,
  ].filter(Boolean);
  if (details.length > 0) {
    lines.push('', ...details, '', 'Mohon bantuannya. Terima kasih.');
  }
  return `https://wa.me/${number}?text=${encodeURIComponent(lines.join('\n'))}`;
}
