import {
  ActivityLog,
  Conversation,
  Project,
  ProjectMember,
  Task,
  TeamMember,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import {
  ensureProjectAccess,
  ensureTeamAccess,
  isAdminRole,
} from '../middleware/authMiddleware.js';
import { logActivity } from '../services/activityService.js';
import { createBulkNotifications } from '../services/notificationService.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const recalculateProjectProgress = async (projectId) => {
  const tasks = await Task.find({ project: projectId }).select('status');
  if (tasks.length === 0) return 0;
  const completed = tasks.filter((t) => t.status === 'Completed').length;
  const progress = Math.round((completed / tasks.length) * 100);
  await Project.findByIdAndUpdate(projectId, { progress });
  return progress;
};

export const listProjects = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query);
  const filter = { isArchived: false };

  if (req.query.team) filter.team = req.query.team;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.search) {
    filter.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { description: { $regex: req.query.search, $options: 'i' } },
    ];
  }

  if (!isAdminRole(req.user.role)) {
    const [teamMemberships, projectMemberships] = await Promise.all([
      TeamMember.find({ user: req.user._id }).select('team'),
      ProjectMember.find({ user: req.user._id }).select('project'),
    ]);
    const myTeams = teamMemberships.map((m) => m.team);
    const myProjects = projectMemberships.map((m) => m.project);

    filter.$and = [
      {
        $or: [
          { team: { $in: myTeams } },
          { _id: { $in: myProjects } },
          { manager: req.user._id },
          { createdBy: req.user._id },
        ],
      },
    ];
  }

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('team', 'name slug')
      .populate('manager', 'name email avatar')
      .populate('createdBy', 'name email')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Project.countDocuments(filter),
  ]);

  const projectIds = projects.map((p) => p._id);
  const [taskStats, memberCounts] = await Promise.all([
    Task.aggregate([
      { $match: { project: { $in: projectIds } } },
      {
        $group: {
          _id: '$project',
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        },
      },
    ]),
    ProjectMember.aggregate([
      { $match: { project: { $in: projectIds } } },
      { $group: { _id: '$project', count: { $sum: 1 } } },
    ]),
  ]);

  const taskMap = new Map(taskStats.map((s) => [s._id.toString(), s]));
  const memberMap = new Map(memberCounts.map((m) => [m._id.toString(), m.count]));

  const enriched = projects.map((p) => {
    const stats = taskMap.get(p._id.toString()) || { total: 0, completed: 0 };
    return {
      ...p,
      taskCount: stats.total,
      completedTaskCount: stats.completed,
      memberCount: memberMap.get(p._id.toString()) || 1,
    };
  });

  return sendSuccess(res, {
    message: 'Projects retrieved',
    data: enriched,
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const createProject = asyncHandler(async (req, res) => {
  const {
    name,
    key,
    description,
    team: teamId,
    manager,
    status,
    priority,
    startDate,
    endDate,
    progress,
    tags,
    members = [],
  } = req.body;

  await ensureTeamAccess(req.user, teamId);

  const managerId = manager || req.user._id;
  const managerUser = await User.findById(managerId);
  if (!managerUser) {
    throw new ApiError(404, 'Assigned project manager not found');
  }

  const project = await Project.create({
    name,
    key,
    description: description || '',
    team: teamId,
    manager: managerId,
    createdBy: req.user._id,
    status: status || 'Planning',
    priority: priority || 'Medium',
    startDate: startDate || new Date(),
    endDate: endDate || null,
    progress: progress ?? 0,
    tags: tags || [],
  });

  const uniqueMemberIds = [
    ...new Set([req.user._id.toString(), managerId.toString(), ...members]),
  ];

  await ProjectMember.insertMany(
    uniqueMemberIds.map((userId) => ({
      project: project._id,
      user: userId,
      role: userId === managerId.toString() ? 'Project Manager' : 'Contributor',
      addedBy: req.user._id,
    })),
    { ordered: false }
  ).catch(() => null);

  await Conversation.create({
    type: 'project',
    name: `${project.name} Chat`,
    team: teamId,
    project: project._id,
    participants: uniqueMemberIds,
    admins: [req.user._id, managerId],
    createdBy: req.user._id,
  });

  const notifyUsers = uniqueMemberIds.filter((id) => id !== req.user._id.toString());
  if (notifyUsers.length) {
    await createBulkNotifications(notifyUsers, {
      sender: req.user._id,
      type: 'project_invitation',
      title: `Added to project ${project.name}`,
      message: `${req.user.name} added you to project "${project.name}".`,
      link: `/projects/${project._id}`,
      metadata: { projectId: project._id },
    });
  }

  await logActivity({
    actor: req.user._id,
    action: 'project_created',
    entityType: 'Project',
    entityId: project._id,
    team: teamId,
    project: project._id,
    summary: `${req.user.name} created project "${project.name}"`,
  });

  const populated = await Project.findById(project._id)
    .populate('team', 'name slug')
    .populate('manager', 'name email avatar');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project created successfully',
    data: populated,
  });
});

export const getProjectDetails = asyncHandler(async (req, res) => {
  const { project, isManager } = await ensureProjectAccess(req.user, req.params.id);

  const [populatedProject, members, tasks, activities] = await Promise.all([
    Project.findById(project._id)
      .populate('team', 'name slug')
      .populate('manager', 'name email avatar role')
      .populate('createdBy', 'name email avatar'),
    ProjectMember.find({ project: project._id })
      .populate('user', 'name email avatar role jobTitle isOnline')
      .sort({ joinedAt: 1 }),
    Task.find({ project: project._id })
      .populate('assignees', 'name email avatar')
      .sort({ order: 1, createdAt: -1 }),
    ActivityLog.find({ project: project._id })
      .populate('actor', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(30),
  ]);

  return sendSuccess(res, {
    message: 'Project details retrieved',
    data: {
      project: populatedProject,
      members,
      tasks,
      activities,
      isManager,
    },
  });
});

export const updateProject = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id, {
    requireManager: true,
  });

  const editableFields = [
    'name',
    'key',
    'description',
    'manager',
    'status',
    'priority',
    'startDate',
    'endDate',
    'progress',
    'tags',
  ];

  for (const field of editableFields) {
    if (req.body[field] !== undefined) {
      project[field] = req.body[field];
    }
  }

  await project.save();

  if (req.body.manager) {
    await ProjectMember.findOneAndUpdate(
      { project: project._id, user: req.body.manager },
      { project: project._id, user: req.body.manager, role: 'Project Manager', addedBy: req.user._id },
      { upsert: true }
    );
  }

  await logActivity({
    actor: req.user._id,
    action: 'project_updated',
    entityType: 'Project',
    entityId: project._id,
    team: project.team,
    project: project._id,
    summary: `${req.user.name} updated project "${project.name}"`,
  });

  const populated = await Project.findById(project._id)
    .populate('team', 'name slug')
    .populate('manager', 'name email avatar');

  return sendSuccess(res, {
    message: 'Project updated successfully',
    data: populated,
  });
});

export const deleteProject = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id, {
    requireManager: true,
  });

  project.isArchived = true;
  await project.save();

  await logActivity({
    actor: req.user._id,
    action: 'project_deleted',
    entityType: 'Project',
    entityId: project._id,
    team: project.team,
    project: project._id,
    summary: `${req.user.name} archived project "${project.name}"`,
  });

  return sendSuccess(res, { message: 'Project deleted successfully' });
});

export const addProjectMember = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id, {
    requireManager: true,
  });
  const { userId, role } = req.body;

  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const member = await ProjectMember.findOneAndUpdate(
    { project: project._id, user: userId },
    { project: project._id, user: userId, role, addedBy: req.user._id },
    { upsert: true, new: true }
  ).populate('user', 'name email avatar role jobTitle');

  await Conversation.updateOne(
    { project: project._id, type: 'project' },
    { $addToSet: { participants: userId } }
  );

  if (userId !== req.user._id.toString()) {
    await createBulkNotifications([userId], {
      sender: req.user._id,
      type: 'project_invitation',
      title: `Added to ${project.name}`,
      message: `${req.user.name} added you to project "${project.name}" as ${role}.`,
      link: `/projects/${project._id}`,
      metadata: { projectId: project._id },
    });
  }

  await logActivity({
    actor: req.user._id,
    action: 'project_member_added',
    entityType: 'Project',
    entityId: project._id,
    team: project.team,
    project: project._id,
    summary: `${req.user.name} added ${user.name} to project "${project.name}"`,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Project member added',
    data: member,
  });
});

export const removeProjectMember = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id, {
    requireManager: true,
  });
  const { userId } = req.params;

  if (project.manager.toString() === userId) {
    throw new ApiError(400, 'Cannot remove the project manager before reassigning');
  }

  await ProjectMember.findOneAndDelete({ project: project._id, user: userId });
  await Conversation.updateOne(
    { project: project._id, type: 'project' },
    { $pull: { participants: userId } }
  );

  return sendSuccess(res, { message: 'Member removed from project' });
});

export const addMilestone = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id, {
    requireManager: true,
  });

  project.milestones.push({
    title: req.body.title,
    description: req.body.description || '',
    dueDate: req.body.dueDate || null,
    completed: Boolean(req.body.completed),
    completedAt: req.body.completed ? new Date() : null,
  });

  await project.save();

  await logActivity({
    actor: req.user._id,
    action: 'milestone_added',
    entityType: 'Project',
    entityId: project._id,
    team: project.team,
    project: project._id,
    summary: `${req.user.name} added milestone "${req.body.title}"`,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Milestone added',
    data: project.milestones,
  });
});

export const toggleMilestone = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id);
  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) {
    throw new ApiError(404, 'Milestone not found');
  }

  milestone.completed =
    req.body.completed !== undefined ? req.body.completed : !milestone.completed;
  milestone.completedAt = milestone.completed ? new Date() : null;
  if (req.body.title) milestone.title = req.body.title;
  if (req.body.dueDate !== undefined) milestone.dueDate = req.body.dueDate;

  await project.save();

  return sendSuccess(res, {
    message: 'Milestone updated',
    data: project.milestones,
  });
});

export const deleteMilestone = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.params.id, {
    requireManager: true,
  });
  const milestone = project.milestones.id(req.params.milestoneId);
  if (!milestone) {
    throw new ApiError(404, 'Milestone not found');
  }

  milestone.deleteOne();
  await project.save();

  return sendSuccess(res, {
    message: 'Milestone removed',
    data: project.milestones,
  });
});
