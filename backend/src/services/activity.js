import Notification from "../models/Notification.js";
import AuditLog from "../models/AuditLog.js";

export async function notifyUsers({ company, recipients, actor = null, type, title, message, link = "" }) {
  const ids = [...new Set((recipients || []).filter(Boolean).map(String))].filter((id) => !actor || id !== String(actor));
  if (!company || !ids.length) return;
  await Notification.insertMany(ids.map((recipient) => ({ company, recipient, actor, type, title, message, link })));
}

export async function audit({ company, actor = null, action, entityType, entityId = null, details = {} }) {
  if (!company) return;
  await AuditLog.create({ company, actor, action, entityType, entityId, details });
}
