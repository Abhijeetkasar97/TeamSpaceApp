import { z } from 'zod';
import {
  CalendarEvent,
  EVENT_TYPES,
  Project,
  ProjectMember,
  Task,
  TeamMember,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { ensureTeamAccess, isAdminRole } from '../middleware/authMiddleware.js';
import { logActivity } from '../services/activityService.js';

export const calendarEventSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(160),
  description: z.string().trim().max(1000).optional(),
  type: z.enum(EVENT_TYPES).default('event'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  allDay: z.boolean().optional(),
  team: z.string().optional().nullable(),
  project: z.string().optional().nullable(),
  task: z.string().optional().nullable(),
  attendees: z.array(z.string()).optional(),
  location: z.string().trim().max(200).optional(),
  color: z.string().trim().optional(),
});

export const updateCalendarEventSchema = calendarEventSchema.partial();

export const listCalendarItems = asyncHandler(async (req, res) => {
  const { start, end, team, project, type } = req.query;

  let accessibleTeamIds = [];
  let accessibleProjectIds = [];

  if (!isAdminRole(req.user.role)) {
    const [tMemberships, pMemberships] = await Promise.all([
      TeamMember.find({ user: req.user._id }).select('team'),
      ProjectMember.find({ user: req.user._id }).select('project'),
    ]);
    accessibleTeamIds = tMemberships.map((m) => m.team);
    accessibleProjectIds = pMemberships.map((m) => m.project);
  }

  const eventFilter = {};
  if (!isAdminRole(req.user.role)) {
    eventFilter.$or = [
      { createdBy: req.user._id },
      { attendees: req.user._id },
      { team: { $in: accessibleTeamIds } },
      { project: { $in: accessibleProjectIds } },
    ];
  }
  if (team) eventFilter.team = team;
  if (project) eventFilter.project = project;
  if (type) eventFilter.type = type;
  if (start && end) {
    eventFilter.startDate = { $lte: new Date(end) };
    eventFilter.endDate = { $gte: new Date(start) };
  }

  const projectFilter = { isArchived: false };
  if (!isAdminRole(req.user.role)) {
    projectFilter.$or = [
      { team: { $in: accessibleTeamIds } },
      { _id: { $in: accessibleProjectIds } },
      { manager: req.user._id },
    ];
  }
  if (team) projectFilter.team = team;
  if (project) projectFilter._id = project;

  const [events, projects] = await Promise.all([
    CalendarEvent.find(eventFilter)
      .populate('team', 'name')
      .populate('project', 'name key')
      .populate('createdBy', 'name email avatar')
      .populate('attendees', 'name email avatar')
      .sort({ startDate: 1 })
      .lean(),
    Project.find(projectFilter).select('name key endDate milestones team status').lean(),
  ]);

  const projectIds = projects.map((p) => p._id);
  const taskFilter = {
    project: { $in: projectIds },
    deadline: { $ne: null },
  };
  if (start && end) {
    taskFilter.deadline = { $gte: new Date(start), $lte: new Date(end) };
  }

  const tasksWithDeadlines = await Task.find(taskFilter)
    .select('title deadline status priority project team')
    .populate('project', 'name key')
    .lean();

  const unifiedItems = [
    ...events.map((ev) => ({
      ...ev,
      source: 'event',
    })),
  ];

  if (!type || type === 'deadline') {
    for (const t of tasksWithDeadlines) {
      unifiedItems.push({
        _id: `task-${t._id}`,
        referenceId: t._id,
        title: `Due: ${t.title}`,
        description: `Task (${t.priority} priority • ${t.status})`,
        type: 'deadline',
        source: 'task',
        startDate: t.deadline,
        endDate: t.deadline,
        allDay: true,
        project: t.project,
        team: t.team,
        color: t.status === 'Completed' ? '#10b981' : '#f97316',
      });
    }

    for (const p of projects) {
      if (p.endDate) {
        unifiedItems.push({
          _id: `project-${p._id}`,
          referenceId: p._id,
          title: `Project Due: ${p.name}`,
          description: `Project deadline (${p.status})`,
          type: 'deadline',
          source: 'project',
          startDate: p.endDate,
          endDate: p.endDate,
          allDay: true,
          project: { _id: p._id, name: p.name, key: p.key },
          team: p.team,
          color: '#ef4444',
        });
      }
    }
  }

  if (!type || type === 'milestone') {
    for (const p of projects) {
      for (const m of p.milestones || []) {
        if (m.dueDate) {
          unifiedItems.push({
            _id: `milestone-${m._id}`,
            referenceId: m._id,
            title: `Milestone: ${m.title}`,
            description: m.description || p.name,
            type: 'milestone',
            source: 'milestone',
            startDate: m.dueDate,
            endDate: m.dueDate,
            allDay: true,
            project: { _id: p._id, name: p.name, key: p.key },
            team: p.team,
            color: m.completed ? '#10b981' : '#8b5cf6',
          });
        }
      }
    }
  }

  unifiedItems.sort((a, b) => new Date(a.startDate) - new Date(b.startDate));

  return sendSuccess(res, {
    message: 'Calendar items retrieved',
    data: unifiedItems,
  });
});

export const createCalendarEvent = asyncHandler(async (req, res) => {
  if (req.body.team) {
    await ensureTeamAccess(req.user, req.body.team);
  }

  const event = await CalendarEvent.create({
    ...req.body,
    team: req.body.team || null,
    project: req.body.project || null,
    task: req.body.task || null,
    createdBy: req.user._id,
  });

  await logActivity({
    actor: req.user._id,
    action: 'calendar_event_created',
    entityType: 'CalendarEvent',
    entityId: event._id,
    team: event.team,
    project: event.project,
    summary: `${req.user.name} scheduled "${event.title}"`,
  });

  const populated = await CalendarEvent.findById(event._id)
    .populate('team', 'name')
    .populate('project', 'name key')
    .populate('createdBy', 'name email avatar');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Event created successfully',
    data: { ...populated.toObject(), source: 'event' },
  });
});

export const updateCalendarEvent = asyncHandler(async (req, res) => {
  const event = await CalendarEvent.findById(req.params.id);
  if (!event) throw new ApiError(404, 'Calendar event not found');

  if (
    event.createdBy.toString() !== req.user._id.toString() &&
    !isAdminRole(req.user.role)
  ) {
    throw new ApiError(403, 'You can only update events you created');
  }

  Object.assign(event, req.body);
  await event.save();

  const populated = await CalendarEvent.findById(event._id)
    .populate('team', 'name')
    .populate('project', 'name key')
    .populate('createdBy', 'name email avatar');

  return sendSuccess(res, {
    message: 'Event updated successfully',
    data: { ...populated.toObject(), source: 'event' },
  });
});

export const deleteCalendarEvent = asyncHandler(async (req, res) => {
  const event = await CalendarEvent.findById(req.params.id);
  if (!event) throw new ApiError(404, 'Calendar event not found');

  if (
    event.createdBy.toString() !== req.user._id.toString() &&
    !isAdminRole(req.user.role)
  ) {
    throw new ApiError(403, 'You can only delete events you created');
  }

  await event.deleteOne();
  return sendSuccess(res, { message: 'Event deleted successfully' });
});
