import generatedPrisma from '../../generated/prisma/index.js';
import { AppError } from '../utils/AppError.js';

const { Decimal } = generatedPrisma.Prisma;

export async function applyWalletEntry(tx, { userId, type, source, amount, orderId, depositId, refundId, idempotencyKey, note }) {
  await tx.$executeRaw`
    INSERT INTO wallets (id, user_id, balance, updated_at)
    VALUES (gen_random_uuid(), ${userId}::uuid, 0, now())
    ON CONFLICT (user_id) DO NOTHING`;

  const [wallet] = await tx.$queryRaw`SELECT id, balance FROM wallets WHERE user_id = ${userId}::uuid FOR UPDATE`;
  const balanceBefore = new Decimal(String(wallet.balance));
  const value = new Decimal(String(amount));
  const balanceAfter = type === 'CREDIT' ? balanceBefore.plus(value) : balanceBefore.minus(value);

  if (balanceAfter.isNegative()) {
    throw new AppError(409, 'Saldo tidak cukup');
  }

  await tx.wallet.update({ where: { id: wallet.id }, data: { balance: balanceAfter } });
  return tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type,
      source,
      amount: value,
      balanceBefore,
      balanceAfter,
      orderId,
      depositId,
      refundId,
      idempotencyKey,
      note,
    },
  });
}
