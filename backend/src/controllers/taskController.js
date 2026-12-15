import {
  ActivityLog,
  Attachment,
  Comment,
  Project,
  ProjectMember,
  Subtask,
  Task,
  TeamMember,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { ensureProjectAccess, isAdminRole } from '../middleware/authMiddleware.js';
import { recalculateProjectProgress } from './projectController.js';
import { logActivity } from '../services/activityService.js';
import { createBulkNotifications } from '../services/notificationService.js';
import { emitToRoom } from '../sockets/socketEmitter.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const populateTaskQuery = (query) =>
  query
    .populate('project', 'name key team status')
    .populate('team', 'name')
    .populate('createdBy', 'name email avatar')
    .populate('assignees', 'name email avatar role')
    .populate('dependencies', 'title status priority');

export const listTasks = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { limit: 50 });
  const filter = {};

  if (req.query.project) {
    await ensureProjectAccess(req.user, req.query.project);
    filter.project = req.query.project;
  } else if (!isAdminRole(req.user.role)) {
    const [teamMemberships, projectMemberships] = await Promise.all([
      TeamMember.find({ user: req.user._id }).select('team'),
      ProjectMember.find({ user: req.user._id }).select('project'),
    ]);
    const accessibleProjects = await Project.find({
      isArchived: false,
      $or: [
        { team: { $in: teamMemberships.map((m) => m.team) } },
        { _id: { $in: projectMemberships.map((m) => m.project) } },
        { manager: req.user._id },
        { createdBy: req.user._id },
      ],
    }).select('_id');
    filter.project = { $in: accessibleProjects.map((p) => p._id) };
  }

  if (req.query.team) filter.team = req.query.team;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.assignee) filter.assignees = req.query.assignee;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.search) {
    filter.$or = [
      { title: { $regex: req.query.search, $options: 'i' } },
      { description: { $regex: req.query.search, $options: 'i' } },
      { labels: { $in: [new RegExp(req.query.search, 'i')] } },
    ];
  }

  const [tasks, total] = await Promise.all([
    populateTaskQuery(Task.find(filter))
      .sort({ order: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(filter),
  ]);

  const taskIds = tasks.map((t) => t._id);
  const [subtaskCounts, commentCounts, attachmentCounts] = await Promise.all([
    Subtask.aggregate([
      { $match: { task: { $in: taskIds } } },
      {
        $group: {
          _id: '$task',
          total: { $sum: 1 },
          completed: { $sum: { $cond: ['$completed', 1, 0] } },
        },
      },
    ]),
    Comment.aggregate([
      { $match: { task: { $in: taskIds } } },
      { $group: { _id: '$task', count: { $sum: 1 } } },
    ]),
    Attachment.aggregate([
      { $match: { task: { $in: taskIds } } },
      { $group: { _id: '$task', count: { $sum: 1 } } },
    ]),
  ]);

  const subMap = new Map(subtaskCounts.map((s) => [s._id.toString(), s]));
  const comMap = new Map(commentCounts.map((c) => [c._id.toString(), c.count]));
  const attMap = new Map(attachmentCounts.map((a) => [a._id.toString(), a.count]));

  const enriched = tasks.map((t) => {
    const sub = subMap.get(t._id.toString()) || { total: 0, completed: 0 };
    return {
      ...t,
      subtaskStats: sub,
      commentsCount: comMap.get(t._id.toString()) || 0,
      attachmentsCount: attMap.get(t._id.toString()) || 0,
    };
  });

  return sendSuccess(res, {
    message: 'Tasks retrieved',
    data: enriched,
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const createTask = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.body.project);

  const countInStatus = await Task.countDocuments({
    project: project._id,
    status: req.body.status || 'To Do',
  });

  const task = await Task.create({
    title: req.body.title,
    description: req.body.description || '',
    project: project._id,
    team: project.team,
    createdBy: req.user._id,
    assignees: req.body.assignees || [],
    status: req.body.status || 'To Do',
    priority: req.body.priority || 'Medium',
    startDate: req.body.startDate || null,
    deadline: req.body.deadline || null,
    labels: req.body.labels || [],
    category: req.body.category || 'General',
    dependencies: req.body.dependencies || [],
    estimatedHours: req.body.estimatedHours || 0,
    order: countInStatus,
  });

  await recalculateProjectProgress(project._id);

  const notifyIds = (req.body.assignees || []).filter(
    (id) => id.toString() !== req.user._id.toString()
  );
  if (notifyIds.length) {
    await createBulkNotifications(notifyIds, {
      sender: req.user._id,
      type: 'task_assigned',
      title: `New task assigned: ${task.title}`,
      message: `${req.user.name} assigned you to "${task.title}" in ${project.name}.`,
      link: `/tasks?task=${task._id}`,
      metadata: { taskId: task._id, projectId: project._id },
    });
  }

  await logActivity({
    actor: req.user._id,
    action: 'task_created',
    entityType: 'Task',
    entityId: task._id,
    team: project.team,
    project: project._id,
    task: task._id,
    summary: `${req.user.name} created task "${task.title}"`,
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();
  const payload = {
    ...populated,
    subtaskStats: { total: 0, completed: 0 },
    commentsCount: 0,
    attachmentsCount: 0,
  };

  emitToRoom(`project:${project._id}`, 'task:created', payload);
  emitToRoom(`team:${project.team}`, 'task:created', payload);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task created successfully',
    data: payload,
  });
});

export const getTaskDetails = asyncHandler(async (req, res) => {
  const existing = await Task.findById(req.params.id);
  if (!existing) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, existing.project);

  const [task, subtasks, comments, attachments, activities] = await Promise.all([
    populateTaskQuery(Task.findById(existing._id)).lean(),
    Subtask.find({ task: existing._id }).populate('assignee', 'name email avatar').sort({ order: 1, createdAt: 1 }),
    Comment.find({ task: existing._id })
      .populate('author', 'name email avatar role')
      .sort({ createdAt: 1 }),
    Attachment.find({ task: existing._id })
      .populate('uploadedBy', 'name email avatar')
      .sort({ createdAt: -1 }),
    ActivityLog.find({ task: existing._id })
      .populate('actor', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(25),
  ]);

  return sendSuccess(res, {
    message: 'Task details retrieved',
    data: { task, subtasks, comments, attachments, activities },
  });
});

export const updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  const prevAssignees = new Set(task.assignees.map((id) => id.toString()));
  const prevStatus = task.status;

  const editableFields = [
    'title',
    'description',
    'assignees',
    'status',
    'priority',
    'startDate',
    'deadline',
    'labels',
    'category',
    'dependencies',
    'estimatedHours',
    'actualHours',
    'order',
  ];

  for (const field of editableFields) {
    if (req.body[field] !== undefined) {
      task[field] = req.body[field];
    }
  }

  await task.save();
  await recalculateProjectProgress(task.project);

  const newAssignees = task.assignees
    .map((id) => id.toString())
    .filter((id) => !prevAssignees.has(id) && id !== req.user._id.toString());

  if (newAssignees.length) {
    await createBulkNotifications(newAssignees, {
      sender: req.user._id,
      type: 'task_assigned',
      title: `Assigned to task: ${task.title}`,
      message: `${req.user.name} assigned you to "${task.title}".`,
      link: `/tasks?task=${task._id}`,
      metadata: { taskId: task._id, projectId: task.project },
    });
  }

  if (req.body.status && req.body.status !== prevStatus) {
    const watchers = task.assignees
      .map((id) => id.toString())
      .filter((id) => id !== req.user._id.toString());
    if (watchers.length) {
      await createBulkNotifications(watchers, {
        sender: req.user._id,
        type: 'task_updated',
        title: `Task moved to ${task.status}`,
        message: `${req.user.name} changed "${task.title}" status from ${prevStatus} to ${task.status}.`,
        link: `/tasks?task=${task._id}`,
        metadata: { taskId: task._id, projectId: task.project },
      });
    }
  }

  await logActivity({
    actor: req.user._id,
    action: 'task_updated',
    entityType: 'Task',
    entityId: task._id,
    team: task.team,
    project: task.project,
    task: task._id,
    summary: `${req.user.name} updated task "${task.title}"`,
    details: req.body,
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();
  emitToRoom(`project:${task.project}`, 'task:updated', populated);
  emitToRoom(`team:${task.team}`, 'task:updated', populated);

  return sendSuccess(res, {
    message: 'Task updated successfully',
    data: populated,
  });
});

export const moveTaskStatus = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  const prevStatus = task.status;
  task.status = req.body.status;
  if (typeof req.body.order === 'number') {
    task.order = req.body.order;
  }
  await task.save();

  await recalculateProjectProgress(task.project);

  await logActivity({
    actor: req.user._id,
    action: 'task_status_changed',
    entityType: 'Task',
    entityId: task._id,
    team: task.team,
    project: task.project,
    task: task._id,
    summary: `${req.user.name} moved "${task.title}" from ${prevStatus} to ${task.status}`,
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();
  emitToRoom(`project:${task.project}`, 'task:moved', populated);
  emitToRoom(`team:${task.team}`, 'task:moved', populated);

  return sendSuccess(res, {
    message: 'Task status updated',
    data: populated,
  });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  await Promise.all([
    Subtask.deleteMany({ task: task._id }),
    Comment.deleteMany({ task: task._id }),
    Task.updateMany({ dependencies: task._id }, { $pull: { dependencies: task._id } }),
    task.deleteOne(),
  ]);

  await recalculateProjectProgress(task.project);

  await logActivity({
    actor: req.user._id,
    action: 'task_deleted',
    entityType: 'Task',
    entityId: task._id,
    team: task.team,
    project: task.project,
    summary: `${req.user.name} deleted task "${task.title}"`,
  });

  emitToRoom(`project:${task.project}`, 'task:deleted', {
    _id: task._id,
    project: task.project,
  });
  emitToRoom(`team:${task.team}`, 'task:deleted', {
    _id: task._id,
    project: task.project,
  });

  return sendSuccess(res, { message: 'Task deleted successfully' });
});

export const addSubtask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  const count = await Subtask.countDocuments({ task: task._id });
  const subtask = await Subtask.create({
    task: task._id,
    title: req.body.title,
    completed: Boolean(req.body.completed),
    assignee: req.body.assignee || null,
    order: count,
    createdBy: req.user._id,
  });

  const populated = await subtask.populate('assignee', 'name email avatar');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Subtask added',
    data: populated,
  });
});

export const updateSubtask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  const subtask = await Subtask.findOne({ _id: req.params.subtaskId, task: task._id });
  if (!subtask) throw new ApiError(404, 'Subtask not found');

  if (req.body.title !== undefined) subtask.title = req.body.title;
  if (req.body.completed !== undefined) subtask.completed = req.body.completed;
  if (req.body.assignee !== undefined) subtask.assignee = req.body.assignee || null;

  await subtask.save();
  const populated = await subtask.populate('assignee', 'name email avatar');

  return sendSuccess(res, {
    message: 'Subtask updated',
    data: populated,
  });
});

export const deleteSubtask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  await Subtask.findOneAndDelete({ _id: req.params.subtaskId, task: task._id });
  return sendSuccess(res, { message: 'Subtask deleted' });
});

export const addComment = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found');

  await ensureProjectAccess(req.user, task.project);

  const comment = await Comment.create({
    task: task._id,
    project: task.project,
    author: req.user._id,
    content: req.body.content,
    mentions: req.body.mentions || [],
  });

  const notifyIds = [
    ...new Set([
      ...task.assignees.map((id) => id.toString()),
      task.createdBy.toString(),
      ...(req.body.mentions || []),
    ]),
  ].filter((id) => id !== req.user._id.toString());

  if (notifyIds.length) {
    await createBulkNotifications(notifyIds, {
      sender: req.user._id,
      type: 'comment_added',
      title: `New comment on ${task.title}`,
      message: `${req.user.name}: ${req.body.content.slice(0, 120)}`,
      link: `/tasks?task=${task._id}`,
      metadata: { taskId: task._id, commentId: comment._id },
    });
  }

  await logActivity({
    actor: req.user._id,
    action: 'comment_added',
    entityType: 'Comment',
    entityId: comment._id,
    team: task.team,
    project: task.project,
    task: task._id,
    summary: `${req.user.name} commented on "${task.title}"`,
  });

  const populated = await comment.populate('author', 'name email avatar role');

  emitToRoom(`project:${task.project}`, 'task:comment', {
    taskId: task._id,
    comment: populated,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Comment added',
    data: populated,
  });
});

export const deleteComment = asyncHandler(async (req, res) => {
  const comment = await Comment.findOne({
    _id: req.params.commentId,
    task: req.params.id,
  });
  if (!comment) throw new ApiError(404, 'Comment not found');

  if (comment.author.toString() !== req.user._id.toString() && !isAdminRole(req.user.role)) {
    throw new ApiError(403, 'You can only delete your own comments');
  }

  await comment.deleteOne();
  return sendSuccess(res, { message: 'Comment deleted' });
});
