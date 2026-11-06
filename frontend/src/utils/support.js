import { api } from '../services/api.js';

export const ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_ATTACHMENT_SIZE = 2 * 1024 * 1024;
export const MAX_ATTACHMENTS = 3;

export const supportStatusLabels = {
  OPEN: 'Dibuka',
  IN_PROGRESS: 'Sedang ditangani',
  WAITING_CUSTOMER: 'Menunggu balasanmu',
  RESOLVED: 'Selesai, menunggu konfirmasimu',
  CLOSED: 'Ditutup',
};

export const supportStatusHelp = {
  OPEN: 'Tiket sudah masuk dan menunggu ditangani tim SYNCORA.',
  IN_PROGRESS: 'Tim SYNCORA sedang menangani tiketmu.',
  WAITING_CUSTOMER: 'Tim SYNCORA sudah membalas dan menunggu balasanmu.',
  RESOLVED: 'Tim SYNCORA menandai masalah ini selesai. Konfirmasi kalau memang sudah beres, atau balas kalau masih ada kendala.',
  CLOSED: 'Tiket sudah ditutup. Buat tiket baru kalau masih ada kendala.',
};

export function attachmentUrl(id, { admin = false } = {}) {
  const base = api.defaults.baseURL ?? '/api';
  return `${base}${admin ? '/admin/support' : '/support'}/attachments/${id}`;
}

export async function uploadAttachments(path, files) {
  for (const file of files) {
    await api.post(path, file, {
      headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
    });
  }
}
