export const adminStatusLabels = {
  OPEN: 'Dibuka',
  IN_PROGRESS: 'Sedang ditangani',
  WAITING_CUSTOMER: 'Menunggu pembeli',
  RESOLVED: 'Selesai, menunggu konfirmasi',
  CLOSED: 'Ditutup',
};

export const priorityLabels = {
  LOW: 'Rendah',
  NORMAL: 'Normal',
  HIGH: 'Tinggi',
  URGENT: 'Mendesak',
};

export function adminEventLabel(event) {
  const actor = event.actor?.username ? ` oleh ${event.actor.username}` : '';
  switch (event.eventType) {
    case 'CREATED':
      return `Tiket dibuat${actor}`;
    case 'STATUS_CHANGED':
      return `Status ${adminStatusLabels[event.oldValue] ?? event.oldValue} → ${adminStatusLabels[event.newValue] ?? event.newValue}${actor}`;
    case 'CONFIRMED':
      return `Pembeli mengonfirmasi masalah selesai${actor}`;
    case 'ASSIGNED':
      return `${event.description ?? 'Penugasan diubah'}${actor}`;
    case 'PRIORITY_CHANGED':
      return `Prioritas ${priorityLabels[event.oldValue] ?? event.oldValue} → ${priorityLabels[event.newValue] ?? event.newValue}${actor}`;
    case 'INTERNAL_NOTE':
      return `Catatan internal ditambahkan${actor}`;
    default:
      return `${event.eventType}${actor}`;
  }
}

export function formatDuration(from, to) {
  const minutes = Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000));
  if (minutes < 60) return `${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam ${minutes % 60} menit`;
  return `${Math.floor(hours / 24)} hari ${hours % 24} jam`;
}
