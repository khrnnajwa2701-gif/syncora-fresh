import { Link } from 'react-router-dom';
import { useApiData } from '../hooks/useApiData.js';
import { api } from '../services/api.js';

function imageUrl(banner) {
  return `${api.defaults.baseURL ?? '/api'}/banners/${banner.id}/image?v=${encodeURIComponent(banner.updatedAt)}`;
}

function BannerCard({ banner }) {
  const content = (
    <article className="card-cut h-full overflow-hidden bg-surface">
      {banner.hasImage && <img src={imageUrl(banner)} alt="" className="aspect-[3/1] w-full object-cover" />}
      <div className="p-4">
        <h2 className="font-display text-xl font-bold">{banner.title}</h2>
        {banner.description && <p className="mt-1 text-sm text-muted">{banner.description}</p>}
      </div>
    </article>
  );
  if (!banner.linkUrl) return content;
  if (banner.linkUrl.startsWith('/')) {
    return <Link to={banner.linkUrl} className="card-glow block h-full">{content}</Link>;
  }
  return (
    <a href={banner.linkUrl} target="_blank" rel="noopener noreferrer" className="card-glow block h-full">
      {content}
    </a>
  );
}

export function BannerStrip() {
  const { data } = useApiData('/banners');
  if (!data?.banners.length) {
    return null;
  }
  return (
    <section aria-label="Promo" className="mx-auto max-w-6xl px-4 pt-6">
      <ul className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
        {data.banners.map((banner) => (
          <li key={banner.id} className="w-[85%] shrink-0 snap-start md:w-[60%]">
            <BannerCard banner={banner} />
          </li>
        ))}
      </ul>
    </section>
  );
}
