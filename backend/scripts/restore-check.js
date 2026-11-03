import { spawnSync } from 'node:child_process';
import path from 'node:path';

const PG_BIN = process.env.PG_BIN ?? (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\18\\bin' : '');
const TEMP_DB = 'syncora_restore_check';
const file = process.argv[2];
if (!file) {
  console.error('Gunakan: node --env-file=.env scripts/restore-check.js FILE_BACKUP');
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL);
const source = url.pathname.slice(1);
const env = { ...process.env, PGPASSWORD: decodeURIComponent(url.password) };
const connection = ['-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username)];
const tool = (name) => path.join(PG_BIN, name);

function run(name, args, options = {}) {
  const result = spawnSync(tool(name), args, { env, encoding: 'utf8', ...options });
  if (result.status !== 0) throw new Error(`${name} gagal: ${result.stderr}`);
  return result.stdout;
}

const QUERY = "SELECT (SELECT count(*) FROM users) || '/' || (SELECT count(*) FROM orders) || '/' || (SELECT count(*) FROM wallet_transactions) || '/' || (SELECT COALESCE(SUM(balance), 0) FROM wallets)";
const dropTemp = () => run('dropdb', [...connection, '--if-exists', TEMP_DB]);

try {
  dropTemp();
  run('createdb', [...connection, '-E', 'UTF8', TEMP_DB]);
  run('pg_restore', [...connection, '--no-owner', '-d', TEMP_DB, file]);
  const original = run('psql', [...connection, '-d', source, '-Atc', QUERY]).trim();
  const restored = run('psql', [...connection, '-d', TEMP_DB, '-Atc', QUERY]).trim();
  console.log(`Asli    (user/pesanan/catatan saldo/total saldo): ${original}`);
  console.log(`Restore (user/pesanan/catatan saldo/total saldo): ${restored}`);
  console.log(original === restored ? 'RESTORE COCOK' : 'RESTORE TIDAK COCOK');
  process.exitCode = original === restored ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  dropTemp();
}
