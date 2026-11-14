import { useApiData } from '../hooks/useApiData.js';
import { NavLink } from 'react-router-dom';

export function NotificationLink({ className, to = '/notifikasi' }) {
  const { data } = useApiData('/notifications', { limit: 1 });
  const unread = data?.unread ?? 0;

  return (
    <NavLink to={to} className={className}>
      Notifikasi{unread > 0 ? ` (${unread})` : ''}
    </NavLink>
  );
}
