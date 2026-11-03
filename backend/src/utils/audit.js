import { logActivity } from '../services/activity.service.js';

export function audit(req, action, entityType, entityId, metadata) {
  return logActivity(null, req, action, { entityType, entityId, metadata });
}
