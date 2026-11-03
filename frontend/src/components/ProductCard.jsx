import { Link } from 'react-router-dom';
import { formatRupiah } from '../utils/format.js';

export function ProductCard({ product }) {
  return (
    <Link to={`/produk/${product.slug}`} className="card-glow block">
      <article className="card-cut flex h-full flex-col bg-surface">
        <div className="flex aspect-[4/3] items-center justify-center bg-surface-2">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span aria-hidden="true" className="font-display text-6xl font-bold text-accent">
              {product.name.replace(/^\[Contoh\]\s*/, '').charAt(0)}
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1 p-4">
          <h3 className="font-display text-lg font-bold leading-snug">{product.name}</h3>
          <p className="text-sm text-muted">{product.category.name}</p>
          {product.startingPrice && (
            <p className="mt-auto pt-2 text-sm">
              Mulai <strong className="text-accent">{formatRupiah(product.startingPrice)}</strong>
            </p>
          )}
        </div>
      </article>
    </Link>
  );
}
