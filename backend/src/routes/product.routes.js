import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as service from '../services/product.service.js';
import { canReadCost } from '../services/auth.service.js';
import { audit } from '../utils/audit.js';
import { idParamSchema } from '../validators/category.validator.js';
import {
  createProductSchema,
  createVariantSchema,
  listProductsQuerySchema,
  slugParamSchema,
  updateProductSchema,
  updateVariantSchema,
  variantParamSchema,
} from '../validators/product.validator.js';

export const publicProductRouter = Router();

publicProductRouter.get('/', async (req, res) => {
  res.json(await service.listPublicProducts(listProductsQuerySchema.parse(req.query)));
});

publicProductRouter.get('/:slug', async (req, res) => {
  const { slug } = slugParamSchema.parse(req.params);
  res.json({ product: await service.getPublicProduct(slug) });
});

export const adminProductRouter = Router();

adminProductRouter.use(authenticate);

// Menulis harga modal butuh izin yang sama dengan melihatnya.
const requireCostAccess = requirePermission('cost.read');

function requireCostAccessForCostChange(req, res, next) {
  if (req.body && Object.hasOwn(req.body, 'costPrice')) return requireCostAccess(req, res, next);
  return next();
}

adminProductRouter.get('/', requirePermission('product.read'), async (req, res) => {
  res.json({ products: await service.listAdminProducts({ canReadCost: await canReadCost(req.user) }) });
});

adminProductRouter.post('/', requirePermission('product.create'), async (req, res) => {
  const product = await service.createProduct(createProductSchema.parse(req.body));
  await audit(req, 'product.create', 'product', product.id, { slug: product.slug });
  res.status(201).json({ product });
});

adminProductRouter.patch('/:id', requirePermission('product.update'), async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const product = await service.updateProduct(id, updateProductSchema.parse(req.body));
  await audit(req, 'product.update', 'product', id, { fields: Object.keys(req.body) });
  res.json({ product });
});

adminProductRouter.delete('/:id', requirePermission('product.delete'), async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await service.deleteProduct(id);
  await audit(req, 'product.delete', 'product', id);
  res.json({ message: 'Produk dihapus' });
});

adminProductRouter.post('/:id/variants', requirePermission('product.update'), requireCostAccess, async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const variant = await service.createVariant(id, createVariantSchema.parse(req.body));
  await audit(req, 'variant.create', 'variant', variant.id, { productId: id });
  res.status(201).json({ variant });
});

adminProductRouter.patch(
  '/:id/variants/:variantId',
  requirePermission('product.update'),
  requireCostAccessForCostChange,
  async (req, res) => {
    const { id, variantId } = variantParamSchema.parse(req.params);
    const variant = await service.updateVariant(id, variantId, updateVariantSchema.parse(req.body));
    await audit(req, 'variant.update', 'variant', variantId, { fields: Object.keys(req.body) });
    res.json({ variant: (await canReadCost(req.user)) ? variant : service.hideCost(variant) });
  },
);

adminProductRouter.delete('/:id/variants/:variantId', requirePermission('product.delete'), async (req, res) => {
  const { id, variantId } = variantParamSchema.parse(req.params);
  await service.deleteVariant(id, variantId);
  await audit(req, 'variant.delete', 'variant', variantId);
  res.json({ message: 'Variant dihapus' });
});

