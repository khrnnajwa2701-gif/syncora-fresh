import { prisma } from '../src/config/database.js';
import { hashPassword } from '../src/utils/password.js';

try {
  const password = process.env.NEW_OWNER_PASSWORD ?? '';
  if (password.length < 12) throw new Error('Password OWNER minimal 12 karakter.');

  const owners = await prisma.user.findMany({ where: { role: { name: 'OWNER' } } });
  if (owners.length !== 1) throw new Error(`Jumlah OWNER tidak tepat: ${owners.length}`);

  await prisma.user.update({
    where: { id: owners[0].id },
    data: { passwordHash: await hashPassword(password), tokenVersion: { increment: 1 } },
  });
  console.log(`Password diperbarui untuk ${owners[0].username}, panjang ${password.length} karakter`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
