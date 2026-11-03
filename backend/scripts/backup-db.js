import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const PG_BIN = process.env.PG_BIN ?? (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\18\\bin' : '');
const url = new URL(process.env.DATABASE_URL);
const database = url.pathname.slice(1);
const env = { ...process.env, PGPASSWORD: decodeURIComponent(url.password) };
const connection = ['-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username)];
const pgDump = path.join(PG_BIN, 'pg_dump');

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const directory = path.resolve(process.env.BACKUP_DIR ?? '../backups');
mkdirSync(directory, { recursive: true });
const file = path.join(directory, `${database}-${stamp}.dump`);

const result = spawnSync(pgDump, [...connection, '-Fc', '-f', file, database], { env, stdio: 'inherit' });
if (result.status !== 0) {
  console.error('Backup gagal');
  process.exit(1);
}
console.log(`Backup dibuat: ${file}`);
console.log(`Ukuran: ${statSync(file).size} byte`);
