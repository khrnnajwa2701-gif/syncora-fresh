import { useApiData } from '../hooks/useApiData.js';

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' });

export function ProductReviews({ slug }) {
  const { data } = useApiData(`/reviews/product/${encodeURIComponent(slug)}`, { limit: 10 });
  if (!data || data.reviews.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl font-bold">Review pembeli</h2>
      <p className="mt-1 text-sm text-muted">Rata-rata {Number(data.averageRating).toFixed(1)} dari 5, {data.pagination.total} review</p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {data.reviews.map((review) => (
          <li key={review.id} className="py-3">
            <p className="font-medium">{review.name}, {review.rating} dari 5</p>
            {review.comment && <p className="mt-1 max-w-prose whitespace-pre-line text-sm">{review.comment}</p>}
            <p className="mt-1 text-xs text-muted">{dateFormat.format(new Date(review.createdAt))}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
