// Pelacak pengguna online: menyimpan waktu terakhir tiap pengguna login terlihat aktif.
// Disimpan di memori server (hilang saat server restart, lalu terisi lagi dalam beberapa menit).
const WINDOW_MS = 5 * 60 * 1000;
const lastSeen = new Map();

function prune() {
  const cutoff = Date.now() - WINDOW_MS;
  for (const [userId, time] of lastSeen) {
    if (time < cutoff) lastSeen.delete(userId);
  }
}

export function touch(userId) {
  lastSeen.set(userId, Date.now());
  if (lastSeen.size > 5000) prune();
}

export function countOnline() {
  prune();
  return lastSeen.size;
}
