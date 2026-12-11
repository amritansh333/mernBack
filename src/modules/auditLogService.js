import AuditLog from "../models/AuditLog.js";

export async function writeAuditLog({
  adminId,
  action,
  entityType,
  entityId,
  metadata = {},
}) {
  await AuditLog.create({ adminId, action, entityType, entityId, metadata });
}
