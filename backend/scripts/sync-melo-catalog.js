import { prisma } from '../src/config/database.js';
import { syncMeloCatalog } from '../src/services/meloCatalogSync.service.js';

try {
  console.log('=== SYNCORA MELO CATALOG SYNC ===');
  console.log('Mode:', process.env.MELO_MODE);

  const result = await syncMeloCatalog();

  console.log('\n=== SYNC COMPLETE ===');
  console.log(result);
} catch (error) {
  console.error('\nSYNC FAILED:', error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}