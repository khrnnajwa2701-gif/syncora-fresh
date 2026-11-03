import pg from 'pg';
import { settings } from '../src/config/settings.js';

const client = new pg.Client({ connectionString: settings.databaseUrl });
let failed = 0;

async function expectRejected(name, constraint, sql) {
  await client.query('SAVEPOINT test_step');
  try {
    await client.query(sql);
    failed += 1;
    console.log(`GAGAL  ${name}: data salah diterima`);
  } catch (error) {
    if (error.constraint === constraint) {
      console.log(`LULUS  ${name}`);
    } else {
      failed += 1;
      console.log(`GAGAL  ${name}: ${error.message}`);
    }
  }
  await client.query('ROLLBACK TO SAVEPOINT test_step');
}

await client.connect();

try {
  await client.query('BEGIN');

  const { rows: [user] } = await client.query(`
    INSERT INTO users (id, username, email, password_hash, role_id, updated_at)
    SELECT gen_random_uuid(), 'verify_test', 'verify@test.invalid', 'not-a-real-hash', id, now()
    FROM roles WHERE name = 'BUYER' RETURNING id`);

  const { rows: [wallet] } = await client.query(`
    INSERT INTO wallets (id, user_id, balance, updated_at)
    VALUES (gen_random_uuid(), '${user.id}', 100, now()) RETURNING id`);

  const { rows: [deposit] } = await client.query(`
    INSERT INTO deposits (id, deposit_number, user_id, amount, updated_at)
    VALUES (gen_random_uuid(), 'VERIFY-1', '${user.id}', 10, now()) RETURNING id`);

  const insertTx = (key, after, depositId = 'NULL') => `
    INSERT INTO wallet_transactions
      (id, wallet_id, type, source, amount, balance_before, balance_after, deposit_id, idempotency_key)
    VALUES
      (gen_random_uuid(), '${wallet.id}', 'CREDIT', 'DEPOSIT', 10, 100, ${after}, ${depositId}, '${key}')`;

  await client.query(insertTx('verify-1', 110, `'${deposit.id}'`));

  await expectRejected('Saldo minus', 'wallets_balance_non_negative',
    `UPDATE wallets SET balance = -1 WHERE id = '${wallet.id}'`);
  await expectRejected('Hitungan saldo salah', 'wallet_tx_balance_math',
    insertTx('verify-2', 999));
  await expectRejected('Transaksi saldo ganda', 'wallet_transactions_idempotency_key_key',
    insertTx('verify-1', 110));
  await expectRejected('Deposit dikreditkan dua kali', 'wallet_transactions_deposit_id_key',
    insertTx('verify-3', 110, `'${deposit.id}'`));
  await expectRejected('Pembayaran tanpa tujuan', 'payments_single_owner', `
    INSERT INTO payments (id, method, amount, idempotency_key, updated_at)
    VALUES (gen_random_uuid(), 'QRIS', 10, 'verify-payment', now())`);

  const insertWebhook = `
    INSERT INTO payment_webhooks (id, gateway, event_key, signature_valid, payload)
    VALUES (gen_random_uuid(), 'VERIFY', 'event-1', true, '{}')`;
  await client.query(insertWebhook);
  await expectRejected('Webhook ganda', 'payment_webhooks_gateway_event_key_key', insertWebhook);

  await expectRejected('Diskon lebih dari 100%', 'vouchers_discount_valid', `
    INSERT INTO vouchers (id, code, discount_type, discount_value, updated_at)
    VALUES (gen_random_uuid(), 'VERIFY', 'PERCENT', 101, now())`);

  await client.query('ROLLBACK');

  const { rows: [count] } = await client.query('SELECT count(*)::int AS users FROM users');
  console.log(`Data percobaan dibatalkan. Jumlah user: ${count.users}`);
  console.log(failed === 0 ? 'SEMUA LULUS' : `ADA ${failed} TES GAGAL`);
  process.exitCode = failed === 0 ? 0 : 1;
} finally {
  await client.end();
}
