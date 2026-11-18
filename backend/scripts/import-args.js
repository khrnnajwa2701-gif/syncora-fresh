// Pembaca argumen untuk import-products.js. Dipisah supaya bisa diuji tanpa database.
export const IMPORT_PROVIDERS = { DIGIFLAZZ: 'Digiflazz', MELO: 'Melo H2H' };
export const DEFAULT_IMPORT_PROVIDER = 'DIGIFLAZZ';

export function parseArgs(argv) {
  const rest = [];
  let providerCode = DEFAULT_IMPORT_PROVIDER;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--provider') {
      providerCode = String(argv[i + 1] ?? '').toUpperCase();
      i += 1;
    } else if (arg.startsWith('--provider=')) {
      providerCode = arg.slice('--provider='.length).toUpperCase();
    } else {
      rest.push(arg);
    }
  }
  const flags = rest.filter((arg) => arg.startsWith('--'));
  const unknown = flags.filter((arg) => !['--apply', '--draft'].includes(arg));
  if (!Object.hasOwn(IMPORT_PROVIDERS, providerCode)) unknown.push(`--provider ${providerCode || '(kosong)'}`);
  return {
    file: rest.find((arg) => !arg.startsWith('--')),
    apply: flags.includes('--apply'),
    draft: flags.includes('--draft'),
    providerCode,
    unknown,
  };
}
