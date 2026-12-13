import { AuditLog } from '../models/AuditLog.js';

export async function recordAuditLog(params: {
  societyId?: string;
  wingId?: string;
  userId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  ipAddress?: string;
  details?: Record<string, unknown>;
}) {
  try {
    await AuditLog.create(params);
  } catch {
    // Audit logging should not crash the primary operation if non-critical, though logged
  }
}
