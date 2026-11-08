import { useApiData } from '../hooks/useApiData.js';
import { buildWhatsAppLink } from '../utils/whatsapp.js';

export function WhatsAppButton({ ticketNumber, orderNumber, category }) {
  const { data } = useApiData('/public/settings');
  const settings = data?.settings;
  const link = buildWhatsAppLink(settings, { ticketNumber, orderNumber, category });
  if (!link) {
    return null;
  }
  const name = settings['support.whatsapp.display_name'] || 'Admin SYNCORA';
  const hours = settings['support.operating_hours'];

  return (
    <span className="inline-flex flex-col gap-1">
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded border border-accent px-5 py-3 text-center font-bold text-accent hover:bg-surface-2"
      >
        Chat {name} di WhatsApp
      </a>
      {hours && <span className="text-xs text-muted">Jam layanan: {hours}</span>}
    </span>
  );
}
