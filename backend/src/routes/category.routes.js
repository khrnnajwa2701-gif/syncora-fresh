import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as service from '../services/category.service.js';
import { audit } from '../utils/audit.js';
import { createCategorySchema, idParamSchema, updateCategorySchema } from '../validators/category.validator.js';

export const publicCategoryRouter = Router();

publicCategoryRouter.get('/', async (req, res) => {
  res.json({ categories: await service.listPublicCategories() });
});

export const adminCategoryRouter = Router();

adminCategoryRouter.use(authenticate, requirePermission('category.manage'));

adminCategoryRouter.get('/', async (req, res) => {
  res.json({ categories: await service.listAllCategories() });
});

adminCategoryRouter.post('/', async (req, res) => {
  const category = await service.createCategory(createCategorySchema.parse(req.body));
  await audit(req, 'category.create', 'category', category.id, { slug: category.slug });
  res.status(201).json({ category });
});

adminCategoryRouter.patch('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const category = await service.updateCategory(id, updateCategorySchema.parse(req.body));
  await audit(req, 'category.update', 'category', id, { fields: Object.keys(req.body) });
  res.json({ category });
});

adminCategoryRouter.delete('/:id', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await service.deleteCategory(id);
  await audit(req, 'category.delete', 'category', id);
  res.json({ message: 'Kategori dihapus' });
});

