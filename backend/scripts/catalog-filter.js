// Penyaring katalog Melo untuk melo-catalog.js. Dipisah supaya bisa diuji tanpa jaringan.
export const DEFAULT_LIMIT = 30;
export const DEFAULT_MAX_PAGES = 100;

export function parseCatalogArgs(argv) {
  const terms = [];
  const unknown = [];
  const out = { terms, prefix: '', all: false, limit: DEFAULT_LIMIT, maxPages: DEFAULT_MAX_PAGES, unknown };
  for (const arg of argv) {
    if (arg === '--all') out.all = true;
    else if (arg.startsWith('--prefix=')) out.prefix = arg.slice('--prefix='.length).toLowerCase();
    else if (arg.startsWith('--limit=') || arg.startsWith('--max-pages=')) {
      const [name, raw] = arg.slice(2).split('=');
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 1 || value > 1000) unknown.push(arg);
      else if (name === 'limit') out.limit = value;
      else out.maxPages = value;
    } else if (arg.startsWith('--')) unknown.push(arg);
    else terms.push(arg.toLowerCase());
  }
  return out;
}

// Semua kata harus ada di kode SKU, nama, atau jenis. Bawaan: hanya yang tersedia (status active).
export function filterCatalog(items, { terms = [], prefix = '', all = false, limit = DEFAULT_LIMIT } = {}) {
  const matches = items.filter((item) => {
    if (!all && item.status !== 'active') return false;
    const sku = String(item.sku_code ?? '').toLowerCase();
    if (prefix && !sku.startsWith(prefix)) return false;
    const haystack = `${sku} ${item.name ?? ''} ${item.type_name ?? ''}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  return { total: matches.length, rows: matches.slice(0, limit) };
}
