import { prisma } from '../config/database.js';

export function logActivity(client, req, action, { entityType, entityId, metadata } = {}) {
  return (client ?? prisma).activityLog.create({
    data: {
      actorId: req.user.id,
      action,
      entityType,
      entityId,
      metadata,
      ipAddress: req.ip,
    },
  });
}
