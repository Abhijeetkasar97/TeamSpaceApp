import { Notification, User } from '../models/index.js';
import { emitToUser } from '../sockets/socketEmitter.js';
import { sendEmail } from './emailService.js';

const TYPE_TO_PREF_KEY = {
  task_assigned: 'taskAssigned',
  task_updated: 'taskAssigned',
  project_invitation: 'projectUpdates',
  team_invitation: 'projectUpdates',
  project_update: 'projectUpdates',
  new_message: 'messageAlerts',
  deadline_reminder: 'deadlineReminders',
  comment_added: 'taskAssigned',
};

export const createNotification = async ({
  recipient,
  sender = null,
  type,
  title,
  message,
  link = '',
  metadata = {},
}) => {
  if (!recipient) return null;

  const recipientUser = await User.findById(recipient).select(
    'email name notificationPreferences'
  );
  if (!recipientUser) return null;

  const prefKey = TYPE_TO_PREF_KEY[type];
  const prefs = recipientUser.notificationPreferences || {};
  if (prefKey && prefs[prefKey] === false) {
    return null;
  }

  const notification = await Notification.create({
    recipient,
    sender,
    type,
    title,
    message,
    link,
    metadata,
  });

  const populated = await notification.populate('sender', 'name email avatar');

  if (prefs.pushNotifications !== false) {
    emitToUser(recipient, 'notification:new', populated);
  }

  if (prefs.emailNotifications && type !== 'new_message') {
    sendEmail({
      to: recipientUser.email,
      subject: `[TeamSpace] ${title}`,
      text: `${message}\n\nOpen in TeamSpace: ${link || '/'}`,
      html: `<p>Hi ${recipientUser.name},</p><p>${message}</p>`,
    }).catch(() => null);
  }

  return populated;
};

export const createBulkNotifications = async (recipientIds, payload) => {
  const uniqueIds = [...new Set(recipientIds.map((id) => id?.toString()).filter(Boolean))];
  return Promise.all(
    uniqueIds.map((recipient) => createNotification({ ...payload, recipient }))
  );
};
