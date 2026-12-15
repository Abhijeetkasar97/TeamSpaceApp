import { ActivityLog } from '../models/index.js';

export const logActivity = async ({
  actor,
  action,
  entityType,
  entityId,
  team = null,
  project = null,
  task = null,
  summary,
  details = {},
}) => {
  try {
    return await ActivityLog.create({
      actor,
      action,
      entityType,
      entityId,
      team,
      project,
      task,
      summary,
      details,
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record activity:', err.message);
    return null;
  }
};
