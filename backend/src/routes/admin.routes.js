import { Router } from 'express';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { getPermissionKeys } from '../services/auth.service.js';
import { AppError } from '../utils/AppError.js';
import * as service from '../services/adminUser.service.js';
import * as wallet from '../services/wallet.service.js';
import { paginationQuerySchema } from '../validators/wallet.validator.js';
import {
  createAdminSchema,
  listLogsQuerySchema,
  listUsersQuerySchema,
  updatePermissionsSchema,
  updateStatusSchema,
} from '../validators/adminUser.validator.js';
import { idParamSchema } from '../validators/category.validator.js';

export const adminRouter = Router();

adminRouter.use(authenticate);

adminRouter.get('/dashboard', requirePermission('dashboard.read'), async (req, res) => {
  res.json({ stats: await service.getDashboardStats() });
});

adminRouter.get('/badges', async (req, res) => {
  const keys = await getPermissionKeys(req.user);
  if (keys.length === 0) throw new AppError(403, 'Anda tidak memiliki izin untuk tindakan ini');
  res.json({ badges: await service.getAdminBadges(keys) });
});

adminRouter.get('/deposits', requirePermission('deposit.read'), async (req, res) => {
  res.json(await wallet.listAdminDeposits(paginationQuerySchema.parse(req.query)));
});

adminRouter.get('/wallets/reconciliation', requirePermission('wallet.adjust'), async (req, res) => {
  res.json(await wallet.reconcileWallets());
});

adminRouter.get('/users', requirePermission('user.read'), async (req, res) => {
  res.json(await service.listUsers(listUsersQuerySchema.parse(req.query)));
});

adminRouter.post('/admins', requirePermission('admin.manage'), async (req, res) => {
  const user = await service.createAdmin(req, createAdminSchema.parse(req.body));
  res.status(201).json({ user });
});

adminRouter.patch('/users/:id/status', requirePermission('user.manage'), async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { status } = updateStatusSchema.parse(req.body);
  res.json({ user: await service.updateUserStatus(req, id, status) });
});

adminRouter.get('/permissions', requirePermission('permission.manage'), async (req, res) => {
  res.json({ permissions: await service.listAssignablePermissions() });
});

adminRouter.put('/admins/:id/permissions', requirePermission('permission.manage'), async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  const { permissions } = updatePermissionsSchema.parse(req.body);
  res.json({ user: await service.updateAdminPermissions(req, id, permissions) });
});

adminRouter.get('/activity-logs', requirePermission('activity_log.read'), async (req, res) => {
  res.json(await service.listActivityLogs(listLogsQuerySchema.parse(req.query)));
});

