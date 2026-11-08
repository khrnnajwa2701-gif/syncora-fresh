import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import * as faq from '../services/faq.service.js';
import { audit } from '../utils/audit.js';
import { createFaqSchema, faqIdParamSchema, faqSearchQuerySchema, updateFaqSchema } from '../validators/faq.validator.js';

// ---------- Publik: /api/faqs ----------

export const faqRouter = Router();

faqRouter.get('/', async (req, res) => {
  res.json({ faqs: await faq.listPublishedFaqs(faqSearchQuerySchema.parse(req.query)) });
});

// ---------- Panel: /api/admin/faqs ----------

export const adminFaqRouter = Router();
adminFaqRouter.use(authenticate, requirePermission('faq.manage'));

adminFaqRouter.get('/', async (req, res) => {
  res.json({ faqs: await faq.listAllFaqs() });
});

adminFaqRouter.post('/', async (req, res) => {
  const created = await faq.createFaq(createFaqSchema.parse(req.body));
  await audit(req, 'faq.create', 'faq_article', created.id, { title: created.title });
  res.status(201).json({ faq: created });
});

adminFaqRouter.patch('/:id', async (req, res) => {
  const { id } = faqIdParamSchema.parse(req.params);
  const input = updateFaqSchema.parse(req.body);
  const updated = await faq.updateFaq(id, input);
  await audit(req, 'faq.update', 'faq_article', id, { fields: Object.keys(input) });
  res.json({ faq: updated });
});

adminFaqRouter.delete('/:id', async (req, res) => {
  const { id } = faqIdParamSchema.parse(req.params);
  const removed = await faq.deleteFaq(id);
  await audit(req, 'faq.delete', 'faq_article', id, { title: removed.title });
  res.json({ message: 'FAQ dihapus' });
});
