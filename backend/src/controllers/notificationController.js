import { Notification, Task } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { createNotification } from '../services/notificationService.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { limit: 25 });
  const filter = { recipient: req.user._id };

  if (req.query.unreadOnly === 'true') {
    filter.isRead = false;
  }
  if (req.query.type) {
    filter.type = req.query.type;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .populate('sender', 'name email avatar')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
  ]);

  return sendSuccess(res, {
    message: 'Notifications retrieved',
    data: { notifications, unreadCount },
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { isRead: true, readAt: new Date() },
    { new: true }
  );

  if (!notification) {
    throw new ApiError(404, 'Notification not found');
  }

  return sendSuccess(res, {
    message: 'Notification marked as read',
    data: notification,
  });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, isRead: false },
    { isRead: true, readAt: new Date() }
  );

  return sendSuccess(res, { message: 'All notifications marked as read' });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const deleted = await Notification.findOneAndDelete({
    _id: req.params.id,
    recipient: req.user._id,
  });
  if (!deleted) {
    throw new ApiError(404, 'Notification not found');
  }
  return sendSuccess(res, { message: 'Notification deleted' });
});

export const syncDeadlineReminders = asyncHandler(async (req, res) => {
  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const dueSoonTasks = await Task.find({
    assignees: req.user._id,
    status: { $ne: 'Completed' },
    deadline: { $gte: now, $lte: in48Hours },
  }).lean();

  let created = 0;
  for (const task of dueSoonTasks) {
    const existing = await Notification.findOne({
      recipient: req.user._id,
      type: 'deadline_reminder',
      'metadata.taskId': task._id,
      createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    });

    if (!existing) {
      await createNotification({
        recipient: req.user._id,
        type: 'deadline_reminder',
        title: `Upcoming deadline: ${task.title}`,
        message: `"${task.title}" is due on ${new Date(task.deadline).toLocaleDateString()}.`,
        link: `/tasks?task=${task._id}`,
        metadata: { taskId: task._id },
      });
      created += 1;
    }
  }

  return sendSuccess(res, {
    message: 'Deadline reminders checked',
    data: { remindersCreated: created },
  });
});
