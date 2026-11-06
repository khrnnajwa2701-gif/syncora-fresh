import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { getPermissionKeys } from '../services/auth.service.js';
import * as support from '../services/support.service.js';
import { audit } from '../utils/audit.js';
import {
  adminListTicketsQuerySchema,
  assignSchema,
  categoryIdParamSchema,
  createCategorySchema,
  createTicketSchema,
  listTicketsQuerySchema,
  messageSchema,
  prioritySchema,
  statusSchema,
  ticketIdParamSchema,
  updateCategorySchema,
} from '../validators/support.validator.js';

const limiterMessage = { message: 'Terlalu banyak permintaan. Coba lagi nanti.' };
const perUser = (req) => `user:${req.user.id}`;

const createTicketLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: perUser,
  message: limiterMessage,
});

const messageLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: perUser,
  message: limiterMessage,
});

// ---------- Pembeli: /api/support ----------

export const supportRouter = Router();
supportRouter.use(authenticate);

supportRouter.get('/categories', async (req, res) => {
  res.json({ categories: await support.listCategories({ activeOnly: true }) });
});

supportRouter.get('/tickets', async (req, res) => {
  res.json(await support.listMyTickets(req.user.id, listTicketsQuerySchema.parse(req.query)));
});

supportRouter.post('/tickets', createTicketLimiter, async (req, res) => {
  const ticket = await support.createTicket(req.user, createTicketSchema.parse(req.body));
  await audit(req, 'support.ticket.create', 'support_ticket', ticket.id, { ticketNumber: ticket.ticketNumber });
  res.status(201).json({ ticket });
});

supportRouter.get('/tickets/:id', async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  res.json({ ticket: await support.getMyTicket(req.user.id, id) });
});

supportRouter.post('/tickets/:id/messages', messageLimiter, async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const message = await support.addBuyerMessage(req.user, id, messageSchema.parse(req.body));
  res.status(201).json({ message });
});

supportRouter.post('/tickets/:id/confirm', async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const ticket = await support.confirmResolved(req.user, id);
  await audit(req, 'support.ticket.confirm', 'support_ticket', id);
  res.json({ ticket });
});

// ---------- Admin dan Owner: /api/admin/support ----------

export const adminSupportRouter = Router();
adminSupportRouter.use(authenticate);

adminSupportRouter.get('/tickets', requirePermission('support.read'), async (req, res) => {
  res.json(await support.listAdminTickets(req.user.id, adminListTicketsQuerySchema.parse(req.query)));
});

adminSupportRouter.get('/tickets/:id', requirePermission('support.read'), async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const keys = await getPermissionKeys(req.user);
  res.json({ ticket: await support.getAdminTicket(id, { canSeeInternal: keys.includes('support.internal_note') }) });
});

adminSupportRouter.post('/tickets/:id/messages', requirePermission('support.read', 'support.reply'), messageLimiter, async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const message = await support.addStaffMessage(req.user, id, messageSchema.parse(req.body), { internal: false });
  await audit(req, 'support.ticket.reply', 'support_ticket', id);
  res.status(201).json({ message });
});

adminSupportRouter.post('/tickets/:id/notes', requirePermission('support.read', 'support.internal_note'), messageLimiter, async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const message = await support.addStaffMessage(req.user, id, messageSchema.parse(req.body), { internal: true });
  await audit(req, 'support.ticket.internal_note', 'support_ticket', id);
  res.status(201).json({ message });
});

adminSupportRouter.patch('/tickets/:id/status', requirePermission('support.read', 'support.update_status'), async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const input = statusSchema.parse(req.body);
  await support.updateStatus(req.user, id, input);
  await audit(req, 'support.ticket.status', 'support_ticket', id, input);
  res.json({ ticket: await support.getAdminTicket(id, { canSeeInternal: false }) });
});

adminSupportRouter.patch('/tickets/:id/priority', requirePermission('support.read', 'support.update_status'), async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const input = prioritySchema.parse(req.body);
  await support.updatePriority(req.user, id, input);
  await audit(req, 'support.ticket.priority', 'support_ticket', id, input);
  res.json({ ticket: await support.getAdminTicket(id, { canSeeInternal: false }) });
});

adminSupportRouter.get('/assignees', requirePermission('support.read', 'support.assign'), async (req, res) => {
  res.json({ assignees: await support.listAssignees() });
});

adminSupportRouter.patch('/tickets/:id/assign', requirePermission('support.read', 'support.assign'), async (req, res) => {
  const { id } = ticketIdParamSchema.parse(req.params);
  const input = assignSchema.parse(req.body);
  await support.assignTicket(req.user, id, input);
  await audit(req, 'support.ticket.assign', 'support_ticket', id, input);
  res.json({ ticket: await support.getAdminTicket(id, { canSeeInternal: false }) });
});

adminSupportRouter.get('/categories', requirePermission('support.read'), async (req, res) => {
  res.json({ categories: await support.listCategories({ activeOnly: false }) });
});

adminSupportRouter.post('/categories', requirePermission('support.manage_categories'), async (req, res) => {
  const category = await support.createCategory(createCategorySchema.parse(req.body));
  await audit(req, 'support.category.create', 'support_category', String(category.id), { slug: category.slug });
  res.status(201).json({ category });
});

adminSupportRouter.patch('/categories/:categoryId', requirePermission('support.manage_categories'), async (req, res) => {
  const { categoryId } = categoryIdParamSchema.parse(req.params);
  const input = updateCategorySchema.parse(req.body);
  const category = await support.updateCategory(categoryId, input);
  await audit(req, 'support.category.update', 'support_category', String(categoryId), input);
  res.json({ category });
});
