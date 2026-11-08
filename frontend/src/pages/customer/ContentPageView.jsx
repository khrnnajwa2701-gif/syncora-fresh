import { useParams } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData.js';
import { formatDateTime } from '../../utils/orderLabels.js';

export function ContentPageView() {
  const { slug } = useParams();
  const { loading, data, error } = useApiData(`/pages/${slug}`);
  const page = data?.page;

  return (
    <section className="mx-auto max-w-3xl px-4 py-10">
      {loading && <p className="text-muted">Memuat halaman...</p>}
      {error && <p role="alert">{error}</p>}
      {page && (
        <article>
          <h1 className="font-display text-4xl font-bold">{page.title}</h1>
          <p className="mt-2 text-sm text-muted">Terakhir diperbarui {formatDateTime(page.updatedAt)}</p>
          {page.body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index} className="mt-4 max-w-prose whitespace-pre-wrap leading-relaxed">{paragraph}</p>
          ))}
        </article>
      )}
    </section>
  );
}
