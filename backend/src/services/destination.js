import { AppError } from '../utils/AppError.js';

// Aturan isi tiap kolom data tujuan. Dipisah dari order.service.js supaya bisa diuji tanpa database.
const destinationRules = {
  userId: /^[A-Za-z0-9._-]{1,40}$/,
  zoneId: /^[A-Za-z0-9]{1,20}$/,
  phone: /^\+?[0-9]{8,15}$/,
  destination: /^[A-Za-z0-9+._-]{3,40}$/,
  voucherCode: /^[A-Za-z0-9-]{3,40}$/,
};

// Kolom yang punya daftar pilihan (dropdown) hanya menerima salah satu pilihan itu, persis sama (huruf besar/kecil dihitung).
// Kolom tanpa pilihan memakai aturan di atas.
export function validateDestination(inputFields, destination, productName) {
  const fields = Array.isArray(inputFields) ? inputFields : [];
  const allowed = new Set(fields.map((field) => field.key));
  const clean = {};

  for (const key of Object.keys(destination)) {
    if (!allowed.has(key)) throw new AppError(400, `Data ${key} tidak dipakai untuk ${productName}`);
  }
  for (const field of fields) {
    const value = destination[field.key];
    if (!value) {
      if (field.required) throw new AppError(400, `${field.label} wajib diisi untuk ${productName}`);
      continue;
    }
    if (Array.isArray(field.options) && field.options.length > 0) {
      if (typeof value !== 'string' || !field.options.some((option) => option.value === value)) {
        throw new AppError(400, `${field.label} tidak valid, pilih salah satu yang tersedia`);
      }
    } else if (!destinationRules[field.key]?.test(value)) {
      throw new AppError(400, `${field.label} tidak valid`);
    }
    clean[field.key] = value;
  }
  return clean;
}
