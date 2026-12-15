import {
  ActivityLog,
  Project,
  ProjectMember,
  Task,
  Team,
  TeamMember,
} from '../models/index.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { isAdminRole } from '../middleware/authMiddleware.js';

export const getDashboardOverview = asyncHandler(async (req, res) => {
  let teamFilter = { isArchived: false };
  let projectFilter = { isArchived: false };

  if (!isAdminRole(req.user.role)) {
    const [teamMemberships, projectMemberships, ownedTeams] = await Promise.all([
      TeamMember.find({ user: req.user._id }).select('team'),
      ProjectMember.find({ user: req.user._id }).select('project'),
      Team.find({ owner: req.user._id, isArchived: false }).select('_id'),
    ]);

    const teamIds = [
      ...new Set([
        ...teamMemberships.map((m) => m.team.toString()),
        ...ownedTeams.map((t) => t._id.toString()),
      ]),
    ];
    const projectIds = projectMemberships.map((m) => m.project);

    teamFilter = { _id: { $in: teamIds }, isArchived: false };
    projectFilter = {
      isArchived: false,
      $or: [
        { team: { $in: teamIds } },
        { _id: { $in: projectIds } },
        { manager: req.user._id },
        { createdBy: req.user._id },
      ],
    };
  }

  const [teams, projects] = await Promise.all([
    Team.find(teamFilter).select('name slug createdAt').lean(),
    Project.find(projectFilter)
      .populate('team', 'name')
      .populate('manager', 'name avatar')
      .lean(),
  ]);

  const accessibleProjectIds = projects.map((p) => p._id);
  const taskFilter = { project: { $in: accessibleProjectIds } };

  const [tasks, recentActivities] = await Promise.all([
    Task.find(taskFilter)
      .populate('project', 'name key')
      .populate('assignees', 'name email avatar')
      .sort({ updatedAt: -1 })
      .lean(),
    ActivityLog.find({
      $or: [
        { team: { $in: teams.map((t) => t._id) } },
        { project: { $in: accessibleProjectIds } },
        { actor: req.user._id },
      ],
    })
      .populate('actor', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const now = new Date();
  const statusMap = { 'To Do': 0, 'In Progress': 0, 'In Review': 0, Completed: 0 };
  const priorityMap = { Low: 0, Medium: 0, High: 0, Urgent: 0 };
  const memberProductivityMap = new Map();

  let overdueTasks = 0;
  for (const task of tasks) {
    statusMap[task.status] = (statusMap[task.status] || 0) + 1;
    priorityMap[task.priority] = (priorityMap[task.priority] || 0) + 1;

    if (task.deadline && new Date(task.deadline) < now && task.status !== 'Completed') {
      overdueTasks += 1;
    }

    for (const assignee of task.assignees || []) {
      const key = assignee._id.toString();
      const entry = memberProductivityMap.get(key) || {
        name: assignee.name,
        completed: 0,
        active: 0,
      };
      if (task.status === 'Completed') entry.completed += 1;
      else entry.active += 1;
      memberProductivityMap.set(key, entry);
    }
  }

  const activeProjects = projects.filter((p) => p.status === 'Active').length;
  const completedProjects = projects.filter((p) => p.status === 'Completed').length;
  const completedTasks = statusMap.Completed;
  const pendingTasks = tasks.length - completedTasks;

  const taskDistribution = Object.entries(statusMap).map(([name, value]) => ({
    name,
    value,
  }));

  const priorityDistribution = Object.entries(priorityMap).map(([name, value]) => ({
    name,
    value,
  }));

  const projectPerformance = projects.slice(0, 8).map((p) => {
    const pTasks = tasks.filter((t) => t.project?._id?.toString() === p._id.toString());
    const pDone = pTasks.filter((t) => t.status === 'Completed').length;
    return {
      id: p._id,
      name: p.name.length > 18 ? `${p.name.slice(0, 16)}…` : p.name,
      progress: p.progress || 0,
      totalTasks: pTasks.length,
      completedTasks: pDone,
      status: p.status,
    };
  });

  const teamProductivity = [...memberProductivityMap.values()].slice(0, 8);

  const upcomingDeadlines = tasks
    .filter((t) => t.deadline && t.status !== 'Completed')
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
    .slice(0, 8);

  const recentlyAssignedTasks = tasks
    .filter((t) =>
      (t.assignees || []).some((a) => a._id.toString() === req.user._id.toString())
    )
    .slice(0, 8);

  return sendSuccess(res, {
    message: 'Dashboard overview retrieved',
    data: {
      summary: {
        totalTeams: teams.length,
        totalProjects: projects.length,
        activeProjects,
        completedProjects,
        totalTasks: tasks.length,
        pendingTasks,
        overdueTasks,
        completedTasks,
        completionRate:
          tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0,
      },
      charts: {
        taskDistribution,
        priorityDistribution,
        projectPerformance,
        teamProductivity,
      },
      recentActivities,
      upcomingDeadlines,
      recentlyAssignedTasks,
    },
  });
});
