import { Link } from 'react-router-dom';
import { useApiData } from '../hooks/useApiData.js';

export function MaintenanceBadge() {
  const { data } = useApiData('/public/settings');
  if (data?.settings['maintenance.enabled'] !== true) {
    return null;
  }
  return (
    <Link to="/admin/pengaturan" className="rounded border border-accent px-3 py-1 text-xs font-bold text-accent">
      Maintenance aktif: toko tertutup untuk pembeli
    </Link>
  );
}
