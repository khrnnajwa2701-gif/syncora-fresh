import { prisma } from '../src/config/database.js';

const mappings = await prisma.providerProduct.findMany({
  where: { isActive: true, provider: { code: 'MELO' } },
  include: { variant: { include: { product: { select: { name: true } } } } },
});

const skus = mappings.map((m) => m.providerSku);
const catalog = skus.length
  ? await prisma.providerCatalogItem.findMany({
      where: { provider: { code: 'MELO' }, providerSku: { in: skus } },
    })
  : [];
const bySku = new Map(catalog.map((c) => [c.providerSku, c]));

let updatedCost = 0;
let markedOutOfStock = 0;
let markedAvailable = 0;
const warnings = [];

for (const { providerSku, variant } of mappings) {
  const item = bySku.get(providerSku);
  if (!item) {
    warnings.push({ sku: providerSku, name: `${variant.product.name} - ${variant.name}`, reason: 'SKU tidak ditemukan di katalog MELO' });
    continue;
  }

  const meloPrice = Number(item.price);
  const sellingPrice = Number(variant.sellingPrice);
  const lossRisk = meloPrice > sellingPrice;
  const nextStock = item.status === 'active' && !lossRisk ? 'AVAILABLE' : 'OUT_OF_STOCK';
  const costChanged = Number(variant.costPrice) !== meloPrice;
  const stockChanged = variant.stockStatus !== nextStock;

  if (lossRisk) {
    warnings.push({ sku: providerSku, name: `${variant.product.name} - ${variant.name}`, reason: `Harga MELO (${meloPrice}) > harga jual (${sellingPrice}), ditandai OUT_OF_STOCK` });
  }

  if (costChanged || stockChanged) {
    await prisma.productVariant.update({
      where: { id: variant.id },
      data: {
        costPrice: item.price,
        stockStatus: nextStock,
      },
    });
    if (costChanged) updatedCost += 1;
    if (stockChanged && nextStock === 'OUT_OF_STOCK') markedOutOfStock += 1;
    if (stockChanged && nextStock === 'AVAILABLE') markedAvailable += 1;
  }
}

console.log(JSON.stringify({
  checkedMappings: mappings.length,
  updatedCost,
  markedOutOfStock,
  markedAvailable,
  warnings,
}, null, 2));

await prisma.$disconnect();
