import { prisma } from '../src/config/database.js';
import { syncMeloCatalog } from '../src/services/meloCatalogSync.service.js';

const force = process.argv.includes('--force');

try {
  const result = await syncMeloCatalog({ force });
  const provider = await prisma.provider.findUnique({ where: { code: 'MELO' } });
  const [syncRecord, catalogCount] = await Promise.all([
    prisma.providerCatalogSync.findUnique({ where: { providerId: provider.id } }),
    prisma.providerCatalogItem.count({ where: { providerId: provider.id } }),
  ]);
  console.log('\n=== HASIL SYNC MELO ===');
  console.log(JSON.stringify({ result, syncRecord, catalogCount }, null, 2));
} catch (error) {
  console.error('\nSYNC GAGAL:', error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
