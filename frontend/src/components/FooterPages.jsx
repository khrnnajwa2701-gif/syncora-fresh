import { Link } from 'react-router-dom';
import { useApiData } from '../hooks/useApiData.js';

export function FooterPages() {
  const { data } = useApiData('/pages');
  if (!data?.pages.length) {
    return null;
  }
  return (
    <nav aria-label="Informasi toko" className="flex flex-wrap gap-x-4 gap-y-1">
      {data.pages.map((page) => (
        <Link key={page.slug} to={`/halaman/${page.slug}`} className="hover:text-text">
          {page.title}
        </Link>
      ))}
    </nav>
  );
}
