import { z } from 'zod';
import { Project, ProjectMember, Task, TeamMember } from '../models/index.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { ensureProjectAccess, isAdminRole } from '../middleware/authMiddleware.js';
import { callLLM, getActiveAiProvider, tryParseJson } from '../services/aiService.js';

export const taskDescriptionSchema = z.object({
  title: z.string().trim().min(2).max(180),
  context: z.string().trim().max(1000).optional(),
  priority: z.string().optional(),
});

export const projectPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  goal: z.string().trim().min(5).max(1500),
  durationWeeks: z.number().min(1).max(52).optional().default(4),
});

export const taskBreakdownSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(2000).optional(),
});

export const meetingSummarySchema = z.object({
  notes: z.string().trim().min(10, 'Please enter meeting notes to summarize').max(8000),
  projectName: z.string().trim().optional(),
});

export const projectSummarySchema = z.object({
  projectId: z.string().min(1, 'Project ID is required'),
});

const getAccessibleProjectsForUser = async (user) => {
  if (isAdminRole(user.role)) {
    return Project.find({ isArchived: false }).lean();
  }
  const [teamMemberships, projectMemberships] = await Promise.all([
    TeamMember.find({ user: user._id }).select('team'),
    ProjectMember.find({ user: user._id }).select('project'),
  ]);
  return Project.find({
    isArchived: false,
    $or: [
      { team: { $in: teamMemberships.map((m) => m.team) } },
      { _id: { $in: projectMemberships.map((m) => m.project) } },
      { manager: user._id },
      { createdBy: user._id },
    ],
  }).lean();
};

export const generateTaskDescription = asyncHandler(async (req, res) => {
  const { title, context = '', priority = 'Medium' } = req.body;

  try {
    const llm = await callLLM({
      systemPrompt: 'You are a concise engineering & product manager assistant.',
      userPrompt: `Write a clear, actionable task description with Objective, Acceptance Criteria (bulleted), and Notes for task "${title}" (Priority: ${priority}). Extra context: ${context || 'None'}.`,
    });
    if (llm?.text) {
      return sendSuccess(res, {
        message: 'Task description generated',
        data: { description: llm.text, provider: llm.provider },
      });
    }
  } catch {
    // fallback below
  }

  const description = [
    `Objective:\nDeliver "${title}" with production-ready quality and full alignment with project goals.${context ? ` Context: ${context}` : ''}`,
    `Acceptance Criteria:\n- Implementation fulfills all functional requirements for "${title}"\n- Edge cases, error states, and validation are handled cleanly\n- Changes are reviewed, tested, and verified (${priority} priority)`,
    `Verification:\n- Confirm expected behavior locally and update task status once ready for review.`,
  ].join('\n\n');

  return sendSuccess(res, {
    message: 'Task description generated',
    data: { description, provider: getActiveAiProvider() },
  });
});

export const generateProjectPlan = asyncHandler(async (req, res) => {
  const { name, goal, durationWeeks } = req.body;

  const fallbackPlan = {
    overview: `${durationWeeks}-week execution roadmap for "${name}": ${goal}`,
    milestones: [
      {
        title: 'Phase 1: Discovery & Architecture',
        week: 1,
        deliverables: ['Finalize requirements', 'Design architecture & schemas', 'Set up repository'],
      },
      {
        title: 'Phase 2: Core Implementation',
        week: Math.max(2, Math.ceil(durationWeeks / 2)),
        deliverables: ['Build core backend APIs', 'Implement primary UI workflows', 'Integrate real-time updates'],
      },
      {
        title: 'Phase 3: QA, Polish & Launch',
        week: durationWeeks,
        deliverables: ['End-to-end testing', 'Security & performance audit', 'Production deployment'],
      },
    ],
    suggestedTasks: [
      { title: `Define technical specification for ${name}`, priority: 'High', category: 'Planning' },
      { title: 'Set up database models and API contracts', priority: 'High', category: 'Backend' },
      { title: 'Build core interactive UI components', priority: 'Medium', category: 'Frontend' },
      { title: 'Write automated tests and verify edge cases', priority: 'High', category: 'QA' },
      { title: 'Prepare deployment and release checklist', priority: 'Medium', category: 'DevOps' },
    ],
  };

  try {
    const llm = await callLLM({
      jsonMode: true,
      systemPrompt:
        'Return strict JSON with keys: overview (string), milestones (array of {title, week, deliverables: string[]}), suggestedTasks (array of {title, priority, category}).',
      userPrompt: `Create a ${durationWeeks}-week project plan for "${name}". Goal: ${goal}`,
    });
    if (llm?.text) {
      const parsed = tryParseJson(llm.text, fallbackPlan);
      return sendSuccess(res, {
        message: 'Project plan generated',
        data: { plan: parsed, provider: llm.provider },
      });
    }
  } catch {
    // fallback below
  }

  return sendSuccess(res, {
    message: 'Project plan generated',
    data: { plan: fallbackPlan, provider: getActiveAiProvider() },
  });
});

export const breakdownTaskSubtasks = asyncHandler(async (req, res) => {
  const { title, description = '' } = req.body;

  const fallbackSubtasks = [
    `Review requirements and edge cases for "${title}"`,
    'Design data flow and component/API interface',
    `Implement core functionality for "${title}"`,
    'Add validation, error handling, and loading states',
    'Write and run tests to verify behavior',
  ];

  try {
    const llm = await callLLM({
      jsonMode: true,
      systemPrompt: 'Return strict JSON: { "subtasks": string[] } with 4 to 6 concise actionable subtasks.',
      userPrompt: `Break down task "${title}" into subtasks. Description: ${description || 'N/A'}`,
    });
    if (llm?.text) {
      const parsed = tryParseJson(llm.text, { subtasks: fallbackSubtasks });
      if (Array.isArray(parsed.subtasks) && parsed.subtasks.length > 0) {
        return sendSuccess(res, {
          message: 'Subtasks generated',
          data: { subtasks: parsed.subtasks, provider: llm.provider },
        });
      }
    }
  } catch {
    // fallback below
  }

  return sendSuccess(res, {
    message: 'Subtasks generated',
    data: { subtasks: fallbackSubtasks, provider: getActiveAiProvider() },
  });
});

export const summarizeMeeting = asyncHandler(async (req, res) => {
  const { notes, projectName = 'TeamSpace Project' } = req.body;

  const lines = notes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const actionItems = lines
    .filter((l) => /todo|action|assign|will|need to|follow up|by /i.test(l))
    .slice(0, 6);

  const fallbackSummary = {
    headline: `Meeting Summary — ${projectName}`,
    keyPoints: lines.slice(0, 4),
    actionItems: actionItems.length ? actionItems : lines.slice(0, 3),
    decisions: lines.filter((l) => /decided|agreed|approved|confirmed/i.test(l)).slice(0, 4),
  };

  try {
    const llm = await callLLM({
      jsonMode: true,
      systemPrompt:
        'Summarize meeting notes into strict JSON: { "headline": string, "keyPoints": string[], "actionItems": string[], "decisions": string[] }.',
      userPrompt: `Project: ${projectName}\nNotes:\n${notes}`,
    });
    if (llm?.text) {
      const parsed = tryParseJson(llm.text, fallbackSummary);
      return sendSuccess(res, {
        message: 'Meeting summary generated',
        data: { summary: parsed, provider: llm.provider },
      });
    }
  } catch {
    // fallback below
  }

  return sendSuccess(res, {
    message: 'Meeting summary generated',
    data: { summary: fallbackSummary, provider: getActiveAiProvider() },
  });
});

export const summarizeProjectStatus = asyncHandler(async (req, res) => {
  const { project } = await ensureProjectAccess(req.user, req.body.projectId);
  const tasks = await Task.find({ project: project._id }).lean();

  const now = new Date();
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === 'Completed').length;
  const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
  const inReview = tasks.filter((t) => t.status === 'In Review').length;
  const overdue = tasks.filter(
    (t) => t.deadline && new Date(t.deadline) < now && t.status !== 'Completed'
  ).length;
  const completionRate = total ? Math.round((completed / total) * 100) : 0;

  const health =
    overdue > 2 || (project.endDate && new Date(project.endDate) < now && project.status !== 'Completed')
      ? 'At Risk'
      : overdue > 0
      ? 'Needs Attention'
      : 'On Track';

  const summary = {
    projectName: project.name,
    status: project.status,
    health,
    metrics: { total, completed, inProgress, inReview, overdue, completionRate },
    narrative: `${project.name} is currently ${project.status} (${health}) with ${completed}/${total} tasks completed (${completionRate}%). ${inProgress} task(s) are in progress, ${inReview} in review, and ${overdue} overdue.`,
    recommendations: [
      overdue > 0
        ? `Prioritize resolving ${overdue} overdue task(s) immediately.`
        : 'All tracked task deadlines are currently on schedule.',
      inReview > 0
        ? `Unblock ${inReview} task(s) waiting in "In Review" to accelerate completion.`
        : 'Review upcoming milestones to maintain delivery momentum.',
    ],
  };

  return sendSuccess(res, {
    message: 'Project status summary generated',
    data: { summary, provider: getActiveAiProvider() },
  });
});

export const getProductivityInsights = asyncHandler(async (req, res) => {
  const projects = await getAccessibleProjectsForUser(req.user);
  const projectIds = projects.map((p) => p._id);
  const tasks = await Task.find({ project: { $in: projectIds } }).lean();

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const completedRecently = tasks.filter(
    (t) => t.status === 'Completed' && t.completedAt && new Date(t.completedAt) >= sevenDaysAgo
  ).length;
  const highPriorityPending = tasks.filter(
    (t) => (t.priority === 'High' || t.priority === 'Urgent') && t.status !== 'Completed'
  ).length;
  const unassignedCount = tasks.filter(
    (t) => (!t.assignees || t.assignees.length === 0) && t.status !== 'Completed'
  ).length;
  const totalCompleted = tasks.filter((t) => t.status === 'Completed').length;
  const completionRate = tasks.length ? Math.round((totalCompleted / tasks.length) * 100) : 0;

  const insights = [
    {
      title: 'Weekly Throughput',
      metric: `${completedRecently} tasks`,
      detail: `${completedRecently} task(s) completed in the last 7 days across ${projects.length} project(s).`,
      tone: completedRecently > 0 ? 'positive' : 'neutral',
    },
    {
      title: 'Overall Completion Rate',
      metric: `${completionRate}%`,
      detail: `${totalCompleted} of ${tasks.length} total tasks are marked Completed.`,
      tone: completionRate >= 60 ? 'positive' : 'info',
    },
    {
      title: 'High-Priority Focus',
      metric: `${highPriorityPending} pending`,
      detail:
        highPriorityPending > 0
          ? `${highPriorityPending} High/Urgent task(s) remain open and need prioritization.`
          : 'No open High or Urgent tasks blocking the team.',
      tone: highPriorityPending > 3 ? 'warning' : 'positive',
    },
    {
      title: 'Ownership Coverage',
      metric: `${unassignedCount} unassigned`,
      detail:
        unassignedCount > 0
          ? `Assign owners to ${unassignedCount} open task(s) to avoid bottlenecks.`
          : 'Every open task has at least one assigned owner.',
      tone: unassignedCount > 0 ? 'warning' : 'positive',
    },
  ];

  return sendSuccess(res, {
    message: 'Productivity insights generated',
    data: { insights, provider: getActiveAiProvider() },
  });
});

export const identifyDeadlineRisks = asyncHandler(async (req, res) => {
  const projects = await getAccessibleProjectsForUser(req.user);
  const projectIds = projects.map((p) => p._id);

  const tasks = await Task.find({
    project: { $in: projectIds },
    status: { $ne: 'Completed' },
    deadline: { $ne: null },
  })
    .populate('project', 'name key')
    .populate('assignees', 'name email')
    .lean();

  const now = new Date();
  const in72Hours = new Date(now.getTime() + 72 * 60 * 60 * 1000);

  const risks = tasks
    .map((task) => {
      const due = new Date(task.deadline);
      const hoursLeft = Math.round((due - now) / (1000 * 60 * 60));
      let riskLevel = 'Low';
      let reason = 'On schedule';

      if (due < now) {
        riskLevel = 'Critical';
        reason = `Overdue by ${Math.abs(Math.round(hoursLeft / 24)) || 1} day(s)`;
      } else if (due <= in72Hours && task.status === 'To Do') {
        riskLevel = 'High';
        reason = `Due in ${hoursLeft}h while still in "To Do"`;
      } else if (due <= in72Hours) {
        riskLevel = 'Medium';
        reason = `Due within ${hoursLeft}h`;
      } else if (!task.assignees || task.assignees.length === 0) {
        riskLevel = 'Medium';
        reason = 'Has a deadline but no assignee';
      }

      return {
        taskId: task._id,
        title: task.title,
        project: task.project,
        status: task.status,
        priority: task.priority,
        deadline: task.deadline,
        assignees: task.assignees,
        riskLevel,
        reason,
      };
    })
    .filter((r) => r.riskLevel !== 'Low')
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

  return sendSuccess(res, {
    message: 'Deadline risks analyzed',
    data: { risks, totalFlagged: risks.length, provider: getActiveAiProvider() },
  });
});
