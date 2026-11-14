import { useEffect, useState } from 'react';
import { api } from '../services/api.js';

const REFRESH_MS = 60 * 1000;

// Angka pekerjaan yang menunggu admin. Gagal memuat tidak mengganggu panel, angkanya hanya tidak tampil.
export function useAdminBadges() {
  const [badges, setBadges] = useState({});

  useEffect(() => {
    let active = true;
    const load = () => {
      if (document.hidden) return;
      api
        .get('/admin/badges')
        .then((response) => {
          if (active) setBadges(response.data.badges ?? {});
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return badges;
}
