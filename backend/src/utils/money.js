// Selisih dua nilai uang dari agregat Prisma (Decimal, atau null bila tidak ada baris).
// Dihitung sebagai Decimal agar tidak ada sisa floating point, lalu diubah ke Number di akhir.
export function subtractAmounts(total, deducted) {
  if (!total) return deducted ? 0 - deducted.toNumber() : 0;
  return total.minus(deducted ?? 0).toNumber();
}
